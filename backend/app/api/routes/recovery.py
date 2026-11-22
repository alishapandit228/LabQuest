import logging
import smtplib
from datetime import timedelta
from email.message import EmailMessage
from secrets import token_urlsafe
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, SecretStr
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models import User
from app.models.mvp import ResetToken, RefreshSession
from app.core.security import hash_password
from app.services.sessions import now, aware, digest

router = APIRouter(prefix="/auth", tags=["authentication"])


class Forgot(BaseModel):
    email: EmailStr


class Reset(BaseModel):
    token: str = Field(min_length=32, max_length=200)
    password: SecretStr = Field(min_length=12, max_length=128)


def send_reset(settings, email, raw):
    message = EmailMessage()
    message["Subject"] = "Reset your LabQuest password"
    message["From"] = settings.smtp_sender
    message["To"] = email
    message.set_content(
        f"Your reset link expires in 30 minutes: {settings.public_origin}/reset-password?token={raw}"
    )
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            smtp.starttls()
            if settings.smtp_user:
                smtp.login(
                    settings.smtp_user, settings.smtp_password.get_secret_value()
                )
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        logging.getLogger(__name__).warning(
            "Password recovery email delivery failed; no sensitive details logged"
        )


@router.post("/forgot-password", status_code=202)
def forgot(
    data: Forgot,
    request: Request,
    tasks: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
):
    settings = request.app.state.settings
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if user and user.is_active and settings.smtp_host and settings.smtp_sender:
        raw = token_urlsafe(48)
        db.add(
            ResetToken(
                user_id=user.id,
                token_hash=digest(raw),
                expires_at=now() + timedelta(minutes=30),
            )
        )
        db.commit()
        tasks.add_task(send_reset, settings, user.email, raw)
    return {
        "detail": "If the account is eligible and email delivery is configured, recovery instructions will be sent."
    }


@router.post("/reset-password")
def reset(data: Reset, db: Annotated[Session, Depends(get_db)]):
    row = db.scalar(
        select(ResetToken)
        .where(ResetToken.token_hash == digest(data.token))
        .with_for_update()
    )
    if not row or row.used or aware(row.expires_at) <= now():
        raise HTTPException(400, "Invalid or expired recovery link")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(400, "Invalid recovery link")
    user.password_hash = hash_password(data.password.get_secret_value())
    db.execute(
        update(ResetToken).where(ResetToken.user_id == user.id).values(used=True)
    )
    db.execute(
        update(RefreshSession)
        .where(RefreshSession.user_id == user.id)
        .values(revoked=True)
    )
    db.commit()
    return {"detail": "Password updated. Sign in again."}
