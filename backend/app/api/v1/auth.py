import hashlib
import hmac
import logging
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, status

logger = logging.getLogger("aahar_netra.auth")
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import enforce_rate_limit
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models import (
    AuditLog,
    DailyIntakeLog,
    DailyNutritionSummary,
    EmailOtpChallenge,
    Favorite,
    NutritionGoal,
    ScanHistory,
    ShoppingListItem,
    User,
    UserPreference,
    WatchlistItem,
)
from app.schemas.auth import (
    AuthResponse,
    EmailOtpSendRequest,
    EmailOtpVerifyRequest,
    NutritionGoalOut,
    SupabaseExchangeRequest,
    UserLoginRequest,
    UserOut,
    UserPreferenceOut,
    UserProfileUpdate,
    UserRegisterRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Privacy"])

GOAL_DEFAULTS = {
    "lose_fat": {"cal": 1700, "prot": 85.0, "sugar": 20.0, "sod": 1800.0, "fiber": 32.0, "water": 2500},
    "build_muscle": {"cal": 2400, "prot": 110.0, "sugar": 25.0, "sod": 2000.0, "fiber": 32.0, "water": 3000},
    "eat_better": {"cal": 2000, "prot": 70.0, "sugar": 22.0, "sod": 1900.0, "fiber": 32.0, "water": 2500},
    "stay_healthy": {"cal": 2000, "prot": 65.0, "sugar": 25.0, "sod": 2000.0, "fiber": 30.0, "water": 2500},
}


def _hash_otp(email: str, code: str) -> str:
    settings = get_settings()
    msg = f"{email.lower().strip()}:{code.strip()}".encode("utf-8")
    return hmac.new(settings.secret_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def _send_otp_via_smtp(recipient_email: str, code: str) -> tuple[bool, str | None]:
    settings = get_settings()
    sender_email = (settings.smtp_from_email or settings.smtp_user or "").strip()
    brevo_key = (settings.brevo_api_key or "").strip()
    if not brevo_key and (settings.smtp_password or "").strip().startswith("xkeysib-"):
        brevo_key = settings.smtp_password.strip()

    # 1. Prefer HTTPS API when Brevo API key is provided (fast, works across all cloud firewalls)
    if brevo_key and sender_email:
        try:
            resp = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                json={
                    "sender": {"name": "AaharNetra", "email": sender_email},
                    "to": [{"email": recipient_email}],
                    "subject": "Your AaharNetra verification code",
                    "textContent": (
                        f"Your 6-digit AaharNetra verification code is: {code}\n\n"
                        "This code expires in 10 minutes. Never share this code with anyone."
                    ),
                },
                timeout=10.0,
            )
            if 200 <= resp.status_code < 300:
                return True, None
            logger.warning("Brevo API OTP send failed: status=%s", resp.status_code)
            return (
                False,
                f"Email service rejected request (HTTP {resp.status_code}). Check BREVO_API_KEY and verify SMTP_FROM_EMAIL in Brevo Senders.",
            )
        except Exception as exc:
            logger.warning("Brevo API error: %s", type(exc).__name__)
            return False, "Could not reach Brevo email API right now. Please try again in a moment."

    # 2. Fallback to SMTP (TLS on 587 or SSL on 465)
    if not (settings.smtp_host and sender_email):
        return False, None

    msg = EmailMessage()
    msg["Subject"] = "Your AaharNetra verification code"
    msg["From"] = f"AaharNetra <{sender_email}>"
    msg["To"] = recipient_email
    msg.set_content(
        f"Your 6-digit AaharNetra verification code is: {code}\n\n"
        "This code expires in 10 minutes. Never share this code with anyone."
    )
    try:
        if settings.smtp_port == 465:
            with smtplib.SMTP_SSL(settings.smtp_host, 465, timeout=8) as server:
                if settings.smtp_user and settings.smtp_password:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=8) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                if settings.smtp_user and settings.smtp_password:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
        return True, None
    except smtplib.SMTPAuthenticationError:
        logger.warning("SMTP authentication failed for host=%s", settings.smtp_host)
        return False, "SMTP login failed. Double-check SMTP_USER and SMTP_PASSWORD on Render (or switch to BREVO_API_KEY)."
    except smtplib.SMTPRecipientsRefused:
        return False, "The email address could not receive mail."
    except Exception as exc:
        logger.warning("SMTP send failed host=%s err=%s", settings.smtp_host, type(exc).__name__)
        return (
            False,
            "SMTP connection failed on this server. Recommended fix: set BREVO_API_KEY (HTTPS) on Render instead of SMTP port 587.",
        )


def _ensure_user_goal_and_pref(db: Session, user: User) -> None:
    if not user.preferences:
        db.add(UserPreference(user_id=user.id, health_consent_given=False))
    if not user.nutrition_goal:
        db.add(NutritionGoal(user_id=user.id, goal_type="stay_healthy"))
    db.flush()


def _serialize_user(user: User) -> UserOut:
    pref_out = None
    if user.preferences:
        p = user.preferences
        pref_out = UserPreferenceOut(
            age_group=p.age_group,
            dietary_preference=p.dietary_preference,
            is_vegetarian=p.is_vegetarian,
            is_vegan=p.is_vegan,
            lactose_intolerant=p.lactose_intolerant,
            gluten_restricted=p.gluten_restricted,
            allergies=p.allergies_json or [],
            fitness_goals=p.fitness_goals_json or [],
            weight_goal=p.weight_goal,
            sugar_reduction=p.sugar_reduction,
            sodium_reduction=p.sodium_reduction,
            health_considerations=p.health_considerations_json or [],
            health_consent_given=p.health_consent_given,
            health_consent_at=p.health_consent_at,
            scan_history_ai_consent=p.scan_history_ai_consent,
        )
    goal_out = None
    if user.nutrition_goal:
        g = user.nutrition_goal
        goal_out = NutritionGoalOut(
            goal_type=g.goal_type,
            daily_calories_kcal=g.daily_calories_kcal,
            daily_protein_g=g.daily_protein_g,
            daily_sugar_g=g.daily_sugar_g,
            daily_sodium_mg=g.daily_sodium_mg,
            daily_fiber_g=g.daily_fiber_g,
            daily_water_ml=g.daily_water_ml,
            diet_type=g.diet_type,
        )
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        preferred_language=user.preferred_language,
        preferred_jurisdiction=user.preferred_jurisdiction,
        theme_preference=user.theme_preference,
        text_size=user.text_size,
        reduced_motion=user.reduced_motion,
        onboarding_completed=user.onboarding_completed,
        created_at=user.created_at,
        preferences=pref_out,
        nutrition_goal=goal_out,
    )


@router.post("/otp/send")
async def send_email_otp(
    payload: EmailOtpSendRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    enforce_rate_limit(request, bucket="auth_otp_send", limit=10)
    settings = get_settings()
    email = payload.email.lower().strip()

    # 1. If Supabase Auth is configured server-side, delegate OTP delivery cleanly
    if settings.supabase_url and settings.supabase_anon_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{settings.supabase_url.rstrip('/')}/auth/v1/otp",
                    headers={
                        "apikey": settings.supabase_anon_key,
                        "Content-Type": "application/json",
                    },
                    json={"email": email, "create_user": True},
                )
            if resp.status_code in {200, 204}:
                return {
                    "status": "sent",
                    "provider": "supabase",
                    "expires_in_seconds": 600,
                    "resend_after_seconds": 60,
                    "message": "Verification code sent to your email.",
                }
        except Exception:
            pass

    # 2. Server-side hashed 6-digit OTP fallback (10-minute TTL, hashed via HMAC-SHA256)
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    db.query(EmailOtpChallenge).filter(
        EmailOtpChallenge.email == email,
        EmailOtpChallenge.consumed_at.is_(None),
    ).update({"consumed_at": datetime.now(timezone.utc)})

    challenge = EmailOtpChallenge(
        email=email,
        code_hash=_hash_otp(email, code),
        expires_at=expires_at,
        attempts=0,
    )
    db.add(challenge)
    db.commit()

    sent_smtp, smtp_err = _send_otp_via_smtp(email, code)

    if not sent_smtp and settings.environment in {"production", "staging"}:
        if smtp_err:
            raise HTTPException(status_code=502, detail=smtp_err)
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured on the server yet. Please configure Supabase Auth or SMTP.",
        )

    res = {
        "status": "sent",
        "provider": "smtp" if sent_smtp else "local_dev",
        "expires_in_seconds": 600,
        "resend_after_seconds": 60,
        "message": "Verification code sent to your email.",
    }
    # Never expose OTP codes outside local development/test
    if not sent_smtp and settings.environment in {"development", "test"}:
        res["dev_test_otp"] = code
    return res


@router.post("/otp/verify", response_model=AuthResponse)
async def verify_email_otp(
    payload: EmailOtpVerifyRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    enforce_rate_limit(request, bucket="auth_otp_verify", limit=20)
    settings = get_settings()
    email = payload.email.lower().strip()
    otp = payload.otp.strip()
    supabase_uid = None

    # 1. Try Supabase Auth verification if configured
    verified = False
    if settings.supabase_url and settings.supabase_anon_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{settings.supabase_url.rstrip('/')}/auth/v1/verify",
                    headers={
                        "apikey": settings.supabase_anon_key,
                        "Content-Type": "application/json",
                    },
                    json={"email": email, "token": otp, "type": "email"},
                )
            if resp.status_code == 200:
                verified = True
                sb_user = resp.json().get("user") or {}
                supabase_uid = sb_user.get("id")
        except Exception:
            pass

    # 2. Verify local HMAC-SHA256 OTP challenge
    if not verified:
        challenge = (
            db.query(EmailOtpChallenge)
            .filter(
                EmailOtpChallenge.email == email,
                EmailOtpChallenge.consumed_at.is_(None),
            )
            .order_by(EmailOtpChallenge.id.desc())
            .first()
        )
        if not challenge:
            raise HTTPException(
                status_code=400,
                detail={"code": "OTP_INVALID", "message": "No active code found. Please request a new code."},
            )
        exp = challenge.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > exp:
            challenge.consumed_at = datetime.now(timezone.utc)
            db.commit()
            raise HTTPException(
                status_code=400,
                detail={"code": "OTP_EXPIRED", "message": "This verification code has expired. Tap Resend code."},
            )
        if challenge.attempts >= 5:
            raise HTTPException(
                status_code=429,
                detail={"code": "OTP_LOCKED", "message": "Too many incorrect attempts. Please request a new code."},
            )

        if not hmac.compare_digest(challenge.code_hash, _hash_otp(email, otp)):
            challenge.attempts += 1
            db.commit()
            raise HTTPException(
                status_code=400,
                detail={"code": "OTP_INCORRECT", "message": "Incorrect verification code. Please check and try again."},
            )

        challenge.consumed_at = datetime.now(timezone.utc)
        verified = True

    # 3. Retrieve or provision persistent user profile
    user = db.query(User).filter(User.email == email).first()
    if not user:
        fallback_name = email.split("@", 1)[0].replace(".", " ").title()[:80] or "Aahar Member"
        user = User(
            email=email,
            supabase_uid=supabase_uid,
            full_name=fallback_name,
            password_hash="!otp-only",
            role="user",
            preferred_language=payload.preferred_language,
            preferred_jurisdiction=payload.preferred_jurisdiction,
            onboarding_completed=False,
        )
        db.add(user)
        db.flush()
    elif supabase_uid and not user.supabase_uid:
        user.supabase_uid = supabase_uid

    _ensure_user_goal_and_pref(db, user)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="user.otp_verified",
            resource_type="user",
            resource_id=str(user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), role=user.role)
    return AuthResponse(
        access_token=token,
        requires_onboarding=not user.onboarding_completed,
        user=_serialize_user(user),
    )


@router.post("/supabase/exchange", response_model=AuthResponse)
async def exchange_supabase_token(
    payload: SupabaseExchangeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Exchange a valid Supabase Auth JWT (from frontend Supabase Email OTP) for a backend session."""
    enforce_rate_limit(request, bucket="auth_supabase_exchange", limit=30)
    settings = get_settings()
    sb_uid = None
    email = None

    if settings.supabase_jwt_secret:
        try:
            decoded = jwt.decode(
                payload.supabase_access_token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
            sb_uid = decoded.get("sub")
            email = (decoded.get("email") or "").lower().strip()
        except jwt.InvalidTokenError as exc:
            raise HTTPException(status_code=401, detail="Invalid or expired Supabase session.") from exc
    elif settings.supabase_url and settings.supabase_anon_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                    headers={
                        "apikey": settings.supabase_anon_key,
                        "Authorization": f"Bearer {payload.supabase_access_token}",
                    },
                )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Could not verify Supabase session.")
            data = resp.json()
            sb_uid = data.get("id")
            email = (data.get("email") or "").lower().strip()
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=503, detail="Unable to reach Supabase auth service.") from exc
    else:
        raise HTTPException(status_code=503, detail="Supabase Auth is not configured on backend.")

    if not email:
        raise HTTPException(status_code=400, detail="Supabase user record did not include an email.")

    user = None
    if sb_uid:
        user = db.query(User).filter(User.supabase_uid == sb_uid).first()
    if not user:
        user = db.query(User).filter(User.email == email).first()
    if not user:
        fallback_name = email.split("@", 1)[0].replace(".", " ").title()[:80] or "Aahar Member"
        user = User(
            email=email,
            supabase_uid=sb_uid,
            full_name=fallback_name,
            password_hash="!otp-only",
            role="user",
            preferred_language=payload.preferred_language,
            preferred_jurisdiction=payload.preferred_jurisdiction,
            onboarding_completed=False,
        )
        db.add(user)
        db.flush()
    elif sb_uid and not user.supabase_uid:
        user.supabase_uid = sb_uid

    _ensure_user_goal_and_pref(db, user)
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), role=user.role)
    return AuthResponse(
        access_token=token,
        requires_onboarding=not user.onboarding_completed,
        user=_serialize_user(user),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(request, bucket="auth_register", limit=20)
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="user",
        preferred_language=payload.preferred_language,
        preferred_jurisdiction=payload.preferred_jurisdiction,
    )
    db.add(user)
    db.flush()
    _ensure_user_goal_and_pref(db, user)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="user.register",
            resource_type="user",
            resource_id=str(user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), role=user.role)
    return AuthResponse(access_token=token, requires_onboarding=not user.onboarding_completed, user=_serialize_user(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(request, bucket="auth_login", limit=30)
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    _ensure_user_goal_and_pref(db, user)
    db.commit()
    db.refresh(user)
    token = create_access_token(str(user.id), role=user.role)
    return AuthResponse(access_token=token, requires_onboarding=not user.onboarding_completed, user=_serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _ensure_user_goal_and_pref(db, current_user)
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.preferred_language is not None:
        current_user.preferred_language = payload.preferred_language
    if payload.preferred_jurisdiction is not None:
        current_user.preferred_jurisdiction = payload.preferred_jurisdiction
    if payload.theme_preference is not None:
        current_user.theme_preference = payload.theme_preference
    if payload.text_size is not None:
        current_user.text_size = payload.text_size
    if payload.reduced_motion is not None:
        current_user.reduced_motion = payload.reduced_motion
    if payload.onboarding_completed is not None:
        current_user.onboarding_completed = payload.onboarding_completed

    if payload.preferences is not None:
        p_in = payload.preferences
        has_sensitive = bool(
            p_in.allergies
            or p_in.health_considerations
            or p_in.lactose_intolerant
            or p_in.gluten_restricted
        )
        if has_sensitive and not p_in.health_consent_given:
            raise HTTPException(
                status_code=400,
                detail="Explicit consent is required before storing sensitive health or allergy data.",
            )

        pref = current_user.preferences
        if not pref:
            pref = UserPreference(user_id=current_user.id)
            db.add(pref)

        pref.age_group = p_in.age_group
        pref.dietary_preference = p_in.dietary_preference
        pref.is_vegetarian = p_in.is_vegetarian
        pref.is_vegan = p_in.is_vegan
        pref.lactose_intolerant = p_in.lactose_intolerant
        pref.gluten_restricted = p_in.gluten_restricted
        pref.allergies_json = p_in.allergies if p_in.health_consent_given else []
        pref.fitness_goals_json = p_in.fitness_goals
        pref.weight_goal = p_in.weight_goal
        pref.sugar_reduction = p_in.sugar_reduction
        pref.sodium_reduction = p_in.sodium_reduction
        pref.health_considerations_json = (
            p_in.health_considerations if p_in.health_consent_given else []
        )
        pref.health_consent_given = p_in.health_consent_given
        if p_in.health_consent_given and not pref.health_consent_at:
            pref.health_consent_at = datetime.now(timezone.utc)
        elif not p_in.health_consent_given:
            pref.health_consent_at = None
        pref.scan_history_ai_consent = p_in.scan_history_ai_consent

    if payload.nutrition_goal is not None:
        g_in = payload.nutrition_goal
        goal_row = current_user.nutrition_goal
        if not goal_row:
            goal_row = NutritionGoal(user_id=current_user.id)
            db.add(goal_row)
        if g_in.goal_type is not None:
            goal_row.goal_type = g_in.goal_type
            preset = GOAL_DEFAULTS.get(g_in.goal_type, GOAL_DEFAULTS["stay_healthy"])
            if g_in.daily_calories_kcal is None:
                goal_row.daily_calories_kcal = preset["cal"]
            if g_in.daily_protein_g is None:
                goal_row.daily_protein_g = preset["prot"]
            if g_in.daily_sugar_g is None:
                goal_row.daily_sugar_g = preset["sugar"]
            if g_in.daily_sodium_mg is None:
                goal_row.daily_sodium_mg = preset["sod"]
            if g_in.daily_fiber_g is None:
                goal_row.daily_fiber_g = preset["fiber"]
            if g_in.daily_water_ml is None:
                goal_row.daily_water_ml = preset["water"]
        if g_in.daily_calories_kcal is not None:
            goal_row.daily_calories_kcal = g_in.daily_calories_kcal
        if g_in.daily_protein_g is not None:
            goal_row.daily_protein_g = g_in.daily_protein_g
        if g_in.daily_sugar_g is not None:
            goal_row.daily_sugar_g = g_in.daily_sugar_g
        if g_in.daily_sodium_mg is not None:
            goal_row.daily_sodium_mg = g_in.daily_sodium_mg
        if g_in.daily_fiber_g is not None:
            goal_row.daily_fiber_g = g_in.daily_fiber_g
        if g_in.daily_water_ml is not None:
            goal_row.daily_water_ml = g_in.daily_water_ml
        if g_in.diet_type is not None:
            goal_row.diet_type = g_in.diet_type

    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.get("/export")
def export_my_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scans = db.query(ScanHistory).filter(ScanHistory.user_id == current_user.id).all()
    favs = db.query(Favorite).filter(Favorite.user_id == current_user.id).all()
    watchlist = db.query(WatchlistItem).filter(WatchlistItem.user_id == current_user.id).all()
    intake = db.query(DailyIntakeLog).filter(DailyIntakeLog.user_id == current_user.id).all()
    summaries = db.query(DailyNutritionSummary).filter(DailyNutritionSummary.user_id == current_user.id).all()
    shopping = db.query(ShoppingListItem).filter(ShoppingListItem.user_id == current_user.id).all()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": _serialize_user(current_user).model_dump(),
        "scan_history": [
            {"product_id": s.product_id, "barcode": s.barcode_scanned, "method": s.scan_method, "scanned_at": s.scanned_at.isoformat()}
            for s in scans
        ],
        "favorites": [{"product_id": f.product_id, "notes": f.notes} for f in favs],
        "watchlist": [{"keyword": w.keyword, "reason": w.reason} for w in watchlist],
        "daily_intake_logs": [
            {
                "product_id": i.product_id,
                "quantity": i.quantity_g_or_ml,
                "unit": i.unit,
                "meal_type": i.meal_type,
                "date": i.logged_date.isoformat(),
            }
            for i in intake
        ],
        "daily_summaries": [
            {
                "date": s.summary_date.isoformat(),
                "calories": s.calories_kcal,
                "protein_g": s.protein_g,
                "water_ml": s.water_ml,
            }
            for s in summaries
        ],
        "shopping_list": [
            {"item_name": s.item_name, "quantity_label": s.quantity_label, "is_checked": s.is_checked}
            for s in shopping
        ],
    }


@router.delete("/account")
def delete_my_account(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    uid = current_user.id
    db.add(
        AuditLog(
            actor_user_id=None,
            action="user.account_deleted",
            resource_type="user",
            resource_id=str(uid),
            details_json={"reason": "user_self_deletion"},
            ip_address=request.client.host if request.client else None,
        )
    )
    db.delete(current_user)
    db.commit()
    return {"status": "deleted", "message": "Your account and associated personal data have been removed."}
