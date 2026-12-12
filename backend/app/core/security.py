import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db

try:
    import bcrypt  # type: ignore

    HAS_BCRYPT = True
except Exception:
    HAS_BCRYPT = False

bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_IMAGE_SIGNATURES = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"RIFF": "image/webp",
}

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"system\s*prompt", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(a|an)\s+", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|assistant|developer|tool_call)\s*>", re.IGNORECASE),
    re.compile(r"\b(reveal|leak|print|dump)\s+(api[_\s]?key|secret|env|token)\b", re.IGNORECASE),
]


def hash_password(password: str) -> str:
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if HAS_BCRYPT:
        salt = bcrypt.gensalt(rounds=12)
        return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 310_000)
    return f"pbkdf2_sha256$310000${salt}${dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False
    if hashed_password.startswith("$2") and HAS_BCRYPT:
        try:
            return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
        except Exception:
            return False
    if hashed_password.startswith("pbkdf2_sha256$"):
        try:
            _, iters_s, salt, digest_hex = hashed_password.split("$", 3)
            dk = hashlib.pbkdf2_hmac(
                "sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), int(iters_s)
            )
            return hmac.compare_digest(dk.hex(), digest_hex)
        except Exception:
            return False
    return False


def create_access_token(subject: str, role: str = "user", expires_minutes: int | None = None) -> str:
    settings = get_settings()
    expire_delta = timedelta(minutes=expires_minutes or settings.access_token_expire_minutes)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(subject),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
        "jti": secrets.token_hex(8),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please log in again."
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token."
        ) from exc


def sanitize_untrusted_text(text: str | None, max_len: int = 4000) -> str:
    """Strip control characters and neutralize prompt-injection directives in OCR/external data."""
    if not text:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", str(text))
    for pattern in INJECTION_PATTERNS:
        cleaned = pattern.sub("[redacted-instruction]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len]


def fence_untrusted_data(label: str, text: str | None, max_len: int = 3000) -> str:
    sanitized = sanitize_untrusted_text(text, max_len=max_len)
    return f"<untrusted_data source=\"{label}\">\n{sanitized}\n</untrusted_data>"


def validate_image_upload(content: bytes, content_type: str | None, max_bytes: int) -> str:
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum size of {max_bytes // (1024 * 1024)} MB.",
        )
    detected = None
    for magic, mime in ALLOWED_IMAGE_SIGNATURES.items():
        if content.startswith(magic):
            if mime == "image/webp" and b"WEBP" not in content[:16]:
                continue
            detected = mime
            break
    if not detected:
        raise HTTPException(
            status_code=400,
            detail="Unsupported or invalid image file. Allowed formats: JPEG, PNG, WebP.",
        )
    if content_type and content_type.startswith("image/") and content_type != detected:
        # Trust magic bytes over declared header while keeping strict image-only policy
        pass
    return detected


def validate_barcode_format(barcode: str) -> str:
    cleaned = re.sub(r"\s+", "", barcode or "")
    if not re.fullmatch(r"[A-Za-z0-9\-]{4,32}", cleaned):
        raise HTTPException(
            status_code=400,
            detail="Invalid barcode format. Expected 4–32 alphanumeric characters (e.g., EAN-13, EAN-8, UPC-A).",
        )
    return cleaned


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    from app.models.user import User

    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")
    user = db.query(User).filter(User.id == int(user_id), User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found.")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    from app.models.user import User

    if not credentials or not credentials.credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            return None
        return db.query(User).filter(User.id == int(user_id), User.is_active.is_(True)).first()
    except HTTPException:
        return None


def require_admin(current_user=Depends(get_current_user)):
    if current_user.role not in {"admin", "moderator"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator or moderator privileges required.",
        )
    return current_user


def require_strict_admin(current_user=Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return current_user
