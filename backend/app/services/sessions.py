from datetime import datetime, timedelta, timezone
from hashlib import sha256
from secrets import compare_digest, token_urlsafe
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select, update
from app.models.mvp import RefreshSession
from app.core.security import create_access_token


def now():
    return datetime.now(timezone.utc)


def aware(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def digest(value):
    return sha256(value.encode()).hexdigest()


def check_csrf(request):
    origin = request.headers.get("origin")
    if origin and origin not in [
        request.app.state.settings.public_origin,
        *request.app.state.settings.cors_origins,
    ]:
        raise HTTPException(403, "Untrusted origin")
    cookie = request.cookies.get("labquest_csrf", "")
    header = request.headers.get("x-csrf-token", "")
    if not cookie or not header or not compare_digest(cookie, header):
        raise HTTPException(403, "CSRF validation failed")


def issue(db, user, response, settings, family_id=None):
    raw = token_urlsafe(48)
    row = RefreshSession(
        user_id=user.id,
        family_id=family_id or uuid4(),
        token_hash=digest(raw),
        expires_at=now() + timedelta(days=14),
    )
    db.add(row)
    db.flush()
    token = create_access_token(user.id, settings, session_id=row.id)
    response.set_cookie(
        "labquest_refresh",
        raw,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        max_age=1209600,
        path="/api/v1/auth",
    )
    response.set_cookie(
        "labquest_csrf",
        token_urlsafe(32),
        httponly=False,
        secure=settings.cookie_secure,
        samesite="strict",
        max_age=1209600,
        path="/",
    )
    response.headers["Cache-Control"] = "no-store"
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.jwt_expire_minutes * 60,
    }


def rotate(db, request, response):
    check_csrf(request)
    row = db.scalar(
        select(RefreshSession)
        .where(
            RefreshSession.token_hash
            == digest(request.cookies.get("labquest_refresh", ""))
        )
        .with_for_update()
    )
    if row is None:
        raise HTTPException(401, "Invalid session")
    if row.revoked or row.rotated_at or aware(row.expires_at) <= now():
        db.execute(
            update(RefreshSession)
            .where(RefreshSession.family_id == row.family_id)
            .values(revoked=True)
        )
        db.commit()
        raise HTTPException(401, "Session expired or revoked")
    from app.models.user import User

    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Invalid session")
    row.rotated_at = now()
    result = issue(db, user, response, request.app.state.settings, row.family_id)
    db.commit()
    return result
