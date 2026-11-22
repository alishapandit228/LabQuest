from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, unauthorized
from app.core.security import DUMMY_HASH, create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models.user import User
from app.models.mvp import AuditLog
from app.schemas.auth import LoginInput, RegisterInput, TokenResponse, UserResponse

router = APIRouter(prefix='/auth', tags=['authentication'])


@router.post('/register', response_model=UserResponse, status_code=201)
def register(data: RegisterInput, request: Request, response: Response, db: Annotated[Session, Depends(get_db)]):
    settings = request.app.state.settings
    if data.role == 'faculty':
        raise HTTPException(status_code=403, detail='Faculty self-registration is unavailable')
    if db.scalar(select(User.id).where(func.lower(User.email) == data.email)) is not None:
        raise HTTPException(status_code=409, detail='An account with this email already exists')
    user = User(full_name=data.full_name, email=data.email, role=data.role, password_hash=hash_password(data.password.get_secret_value()))
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        # PostgreSQL unique violation (including concurrent registrations).
        if getattr(exc.orig, 'sqlstate', None) == '23505':
            raise HTTPException(status_code=409, detail='An account with this email already exists') from None
        raise
    db.refresh(user)
    response.headers['Cache-Control'] = 'no-store'
    return user


@router.post('/login', response_model=TokenResponse)
def login(data: LoginInput, request: Request, response: Response, db: Annotated[Session, Depends(get_db)]):
    user = db.scalar(select(User).where(func.lower(User.email) == data.email))
    valid = verify_password(data.password.get_secret_value(), user.password_hash if user else DUMMY_HASH)
    if not valid or user is None or not user.is_active:
        raise unauthorized()
    from app.services.sessions import issue
    result = issue(db, user, response, request.app.state.settings)
    db.add(AuditLog(actor_id=user.id,action='auth.login',target=str(user.id)))
    db.commit()
    return result


@router.get('/me', response_model=UserResponse)
def me(response: Response, user: Annotated[User, Depends(get_current_user)]):
    response.headers['Cache-Control'] = 'no-store'
    return user


@router.post('/refresh', response_model=TokenResponse)
def refresh(request: Request, response: Response, db: Annotated[Session, Depends(get_db)]):
    from app.services.sessions import rotate
    return rotate(db, request, response)


@router.post('/logout', status_code=204)
def logout(request: Request, db: Annotated[Session, Depends(get_db)]):
    from app.services.sessions import check_csrf, digest
    from app.models.mvp import RefreshSession
    from sqlalchemy import update
    check_csrf(request)
    row = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == digest(request.cookies.get('labquest_refresh', ''))))
    if row:
        db.execute(update(RefreshSession).where(RefreshSession.family_id == row.family_id).values(revoked=True)); db.commit()
    response = Response(status_code=204)
    response.delete_cookie('labquest_refresh', path='/api/v1/auth')
    response.delete_cookie('labquest_csrf', path='/')
    return response
