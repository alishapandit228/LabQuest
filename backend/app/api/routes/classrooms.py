from typing import Annotated
from uuid import UUID

from fastapi import HTTPException, APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_role
from app.db.session import get_db
from app.models.assignment import Assignment
from app.models.mvp import LabSession, AuditLog
from app.models.classroom import Classroom, ClassroomMembership
from app.models.user import User
from app.schemas.classroom import (
    ClassroomCreate,
    ClassroomPatch,
    ClassroomResponse,
    JoinInput,
    StudentResponse,
)
from app.services import classrooms as service

router = APIRouter(prefix="/classrooms", tags=["classrooms"])
Database = Annotated[Session, Depends(get_db)]
Authenticated = Annotated[User, Depends(get_current_user)]
Faculty = Annotated[User, Depends(require_role("faculty"))]
Student = Annotated[User, Depends(require_role("student"))]


@router.post(
    "",
    response_model=ClassroomResponse,
    response_model_exclude_none=True,
    status_code=201,
    summary="Create an owned classroom (faculty only)",
)
def create(data: ClassroomCreate, db: Database, user: Faculty, response: Response):
    classroom = service.create_classroom(db, data, user.id)
    response.headers["Cache-Control"] = "no-store"
    return service.response(classroom, user)


@router.get(
    "",
    response_model=list[ClassroomResponse],
    response_model_exclude_none=True,
    summary="List owned or enrolled classrooms",
)
def list_classrooms(
    db: Database,
    user: Authenticated,
    response: Response,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    query = select(Classroom)
    if user.role == "faculty":
        query = query.where(Classroom.owner_id == user.id)
    else:
        query = query.join(ClassroomMembership).where(
            ClassroomMembership.student_id == user.id
        )
    items = db.scalars(
        query.order_by(Classroom.created_at, Classroom.id).offset(offset).limit(limit)
    ).all()
    response.headers["Cache-Control"] = "no-store"
    return [service.response(item, user) for item in items]


@router.post(
    "/join",
    response_model=ClassroomResponse,
    response_model_exclude_none=True,
    status_code=201,
    summary="Enroll the authenticated student using a join code",
)
def join(data: JoinInput, db: Database, user: Student, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return service.response(service.join_classroom(db, data.join_code, user.id), user)


@router.get(
    "/{classroom_id}",
    response_model=ClassroomResponse,
    response_model_exclude_none=True,
)
def details(classroom_id: UUID, db: Database, user: Authenticated, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return service.response(service.visible_classroom(db, classroom_id, user), user)


@router.patch(
    "/{classroom_id}",
    response_model=ClassroomResponse,
    response_model_exclude_none=True,
)
def edit(
    classroom_id: UUID,
    data: ClassroomPatch,
    db: Database,
    user: Faculty,
    response: Response,
):
    response.headers["Cache-Control"] = "no-store"
    classroom = service.owned_classroom(db, classroom_id, user.id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(classroom, field, value)
    db.add(
        AuditLog(actor_id=user.id, action="classroom.update", target=str(classroom_id))
    )
    db.commit()
    db.refresh(classroom)
    return service.response(classroom, user)


@router.delete("/{classroom_id}", status_code=204)
def delete(classroom_id: UUID, db: Database, user: Faculty):
    classroom = service.owned_classroom(db, classroom_id, user.id)
    if (
        db.scalar(
            select(Assignment.id)
            .where(Assignment.classroom_id == classroom_id)
            .limit(1)
        )
        is not None
    ):
        raise HTTPException(
            409, "Delete classroom assignments explicitly before deleting the classroom"
        )
    if (
        db.scalar(
            select(LabSession.id)
            .where(LabSession.classroom_id == classroom_id)
            .limit(1)
        )
        is not None
    ):
        raise HTTPException(409, "Classroom has lab history and cannot be deleted")
    db.delete(classroom)
    db.add(
        AuditLog(actor_id=user.id, action="classroom.delete", target=str(classroom_id))
    )
    db.commit()
    return Response(status_code=204)


@router.post("/{classroom_id}/leave", status_code=204)
def leave(classroom_id: UUID, db: Database, user: Student):
    member = db.scalar(
        select(ClassroomMembership).where(
            ClassroomMembership.classroom_id == classroom_id,
            ClassroomMembership.student_id == user.id,
        )
    )
    if member is None:
        raise service.not_found()
    db.delete(member)
    db.add(
        AuditLog(
            actor_id=user.id,
            action="classroom.membership.remove",
            target=str(classroom_id),
        )
    )
    db.commit()
    return Response(status_code=204)


@router.get("/{classroom_id}/students", response_model=list[StudentResponse])
def students(
    classroom_id: UUID,
    db: Database,
    user: Faculty,
    response: Response,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    service.owned_classroom(db, classroom_id, user.id)
    rows = db.execute(
        select(User, ClassroomMembership.joined_at)
        .join(ClassroomMembership, ClassroomMembership.student_id == User.id)
        .where(ClassroomMembership.classroom_id == classroom_id)
        .order_by(User.full_name, User.id)
        .offset(offset)
        .limit(limit)
    ).all()
    response.headers["Cache-Control"] = "no-store"
    return [
        StudentResponse(
            id=student.id,
            full_name=student.full_name,
            email=student.email,
            joined_at=joined_at,
        )
        for student, joined_at in rows
    ]


@router.delete("/{classroom_id}/students/{student_id}", status_code=204)
def remove_student(classroom_id: UUID, student_id: UUID, db: Database, user: Faculty):
    service.owned_classroom(db, classroom_id, user.id)
    member = db.scalar(
        select(ClassroomMembership).where(
            ClassroomMembership.classroom_id == classroom_id,
            ClassroomMembership.student_id == student_id,
        )
    )
    if member is None:
        raise service.not_found()
    db.delete(member)
    db.add(
        AuditLog(
            actor_id=user.id,
            action="classroom.membership.remove",
            target=str(classroom_id),
        )
    )
    db.commit()
    return Response(status_code=204)
