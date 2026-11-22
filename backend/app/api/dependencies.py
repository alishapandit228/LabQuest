from typing import Annotated, Literal

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_claims
from app.db.session import get_db
from app.models.user import User

bearer = HTTPBearer(auto_error=False)


def unauthorized():
    return HTTPException(
        status_code=401,
        detail="Invalid or missing authentication",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    if not credentials:
        raise unauthorized()
    from app.models.mvp import RefreshSession
    from app.services.sessions import aware, now
    from uuid import UUID

    try:
        claims = decode_access_claims(
            credentials.credentials, request.app.state.settings
        )
        subject = UUID(claims["sub"])
        session_id = UUID(claims["sid"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized() from None
    session = db.get(RefreshSession, session_id)
    if (
        not session
        or session.user_id != subject
        or session.revoked
        or aware(session.expires_at) <= now()
    ):
        raise unauthorized()
    user = db.get(User, subject)
    if user is None or not user.is_active:
        raise unauthorized()
    return user


def require_role(role: Literal["student", "faculty", "admin"]):
    def authorize(user: Annotated[User, Depends(get_current_user)]) -> User:
        if user.role != role:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return authorize
