from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import Settings

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(token_urlsafe(32))


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except (InvalidHashError, VerificationError):
        return False


def create_access_token(user_id: UUID, settings: Settings, session_id: UUID) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iss": settings.jwt_issuer,
        "aud": "labquest-client",
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    if session_id:
        payload["sid"] = str(session_id)
    return jwt.encode(
        payload, settings.jwt_secret.get_secret_value(), algorithm="HS256"
    )


def decode_access_claims(token: str, settings: Settings) -> dict:
    payload = jwt.decode(
        token,
        settings.jwt_secret.get_secret_value(),
        algorithms=["HS256"],
        issuer=settings.jwt_issuer,
        audience="labquest-client",
        options={"require": ["exp", "iat", "nbf", "iss", "aud", "sub", "sid"]},
    )
    UUID(payload["sub"])
    UUID(payload["sid"])
    return payload


def decode_access_token(token: str, settings: Settings) -> UUID:
    return UUID(decode_access_claims(token, settings)["sub"])
