from datetime import timedelta
from secrets import token_urlsafe
from uuid import UUID
from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from app.api.routes.classrooms import Database, Faculty, Student
from app.models import ClassroomMembership, Classroom, User
from app.models.mvp import ClassroomInvitation
from app.services.sessions import now, aware, digest
from app.services.classrooms import owned_classroom
from app.services.mail import send_mail

router = APIRouter(tags=["classroom invitations"])


class InviteInput(BaseModel):
    email: EmailStr


class AcceptInput(BaseModel):
    token: str = Field(min_length=32, max_length=200)


@router.post("/classrooms/{classroom_id}/invitations", status_code=201)
def invite(
    classroom_id: UUID,
    data: InviteInput,
    request: Request,
    response: Response,
    tasks: BackgroundTasks,
    db: Database,
    user: Faculty,
):
    classroom = owned_classroom(db, classroom_id, user.id)
    raw = token_urlsafe(48)
    row = ClassroomInvitation(
        classroom_id=classroom_id,
        email=str(data.email).lower(),
        token_hash=digest(raw),
        expires_at=now() + timedelta(days=2),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    settings = request.app.state.settings
    link = f"{settings.public_origin}/invitations/accept?token={raw}"
    if settings.smtp_host and settings.smtp_sender:
        tasks.add_task(
            send_mail,
            settings,
            row.email,
            "LabQuest classroom invitation",
            f"Join {classroom.name} using your invited college email. Link expires in 48 hours: {link}",
        )
    response.headers["Cache-Control"] = "no-store"
    return {
        "id": row.id,
        "email": row.email,
        "expires_at": row.expires_at,
        "invitation_url": link,
        "email_delivery_configured": bool(settings.smtp_host and settings.smtp_sender),
    }


@router.get("/classrooms/{classroom_id}/invitations")
def invitations(classroom_id: UUID, db: Database, user: Faculty):
    owned_classroom(db, classroom_id, user.id)
    return [
        {
            "id": row.id,
            "email": row.email,
            "expires_at": row.expires_at,
            "status": "Accepted"
            if row.accepted_at
            else "Expired"
            if aware(row.expires_at) <= now()
            else "Pending",
        }
        for row in db.scalars(
            select(ClassroomInvitation)
            .where(ClassroomInvitation.classroom_id == classroom_id)
            .order_by(ClassroomInvitation.expires_at.desc())
            .limit(100)
        )
    ]


@router.post("/invitations/accept")
def accept(data: AcceptInput, db: Database, user: Student):
    # Match the account email server-side; invitation token alone is insufficient.
    classroom_id = db.scalar(
        select(ClassroomInvitation.classroom_id).where(
            ClassroomInvitation.token_hash == digest(data.token)
        )
    )
    if classroom_id is None:
        raise HTTPException(400, "Invalid invitation")
    db.scalar(
        select(Classroom.id).where(Classroom.id == classroom_id).with_for_update()
    )
    row = db.scalar(
        select(ClassroomInvitation)
        .where(ClassroomInvitation.token_hash == digest(data.token))
        .with_for_update()
    )
    if (
        not row
        or row.email != user.email
        or aware(row.expires_at) <= now()
        or row.accepted_at
    ):
        raise HTTPException(400, "Invalid, expired, or ineligible invitation")
    existing = db.scalar(
        select(ClassroomMembership.id).where(
            ClassroomMembership.classroom_id == row.classroom_id,
            ClassroomMembership.student_id == user.id,
        )
    )
    if not existing:
        db.add(ClassroomMembership(classroom_id=row.classroom_id, student_id=user.id))
    row.accepted_at = now()
    db.commit()
    return {"classroom_id": row.classroom_id, "detail": "Classroom invitation accepted"}
