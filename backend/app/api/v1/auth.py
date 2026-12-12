from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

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
    Favorite,
    ScanHistory,
    ShoppingListItem,
    User,
    UserPreference,
    WatchlistItem,
)
from app.schemas.auth import (
    AuthResponse,
    UserLoginRequest,
    UserOut,
    UserPreferenceOut,
    UserProfileUpdate,
    UserRegisterRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Privacy"])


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
    db.add(UserPreference(user_id=user.id, health_consent_given=False))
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
    return AuthResponse(access_token=token, user=_serialize_user(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(request, bucket="auth_login", limit=30)
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(str(user.id), role=user.role)
    return AuthResponse(access_token=token, user=_serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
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
            {"product_id": i.product_id, "quantity": i.quantity_g_or_ml, "unit": i.unit, "date": i.logged_date.isoformat()}
            for i in intake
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
