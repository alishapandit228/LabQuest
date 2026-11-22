from secrets import token_hex

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.classroom import Classroom, ClassroomMembership
from app.models.mvp import AuditLog
from app.schemas.classroom import ClassroomResponse


def generate_join_code():
    return token_hex(
        16
    ).upper()  # 128 bits from the OS CSPRNG; no classroom/user-derived data.


def unique_violation(exc, constraint, sqlite_column):
    original = exc.orig
    if getattr(original, "sqlstate", None) == "23505":
        return (
            getattr(getattr(original, "diag", None), "constraint_name", None)
            == constraint
        )
    # SQLite is used only by the isolated tests.
    return str(original) == f"UNIQUE constraint failed: {sqlite_column}"


def not_found():
    return HTTPException(status_code=404, detail="Classroom or membership not found")


def owned_classroom(db, classroom_id, owner_id):
    classroom = db.scalar(
        select(Classroom)
        .where(Classroom.id == classroom_id, Classroom.owner_id == owner_id)
        .with_for_update()
    )
    if classroom is None:
        raise not_found()
    return classroom


def visible_classroom(db, classroom_id, user):
    if user.role == "faculty":
        query = select(Classroom).where(
            Classroom.id == classroom_id, Classroom.owner_id == user.id
        )
    else:
        query = (
            select(Classroom)
            .join(ClassroomMembership)
            .where(
                Classroom.id == classroom_id, ClassroomMembership.student_id == user.id
            )
        )
    classroom = db.scalar(query)
    if classroom is None:
        raise not_found()
    return classroom


def response(classroom, user):
    data = {
        field: getattr(classroom, field)
        for field in [
            "id",
            "name",
            "subject",
            "description",
            "owner_id",
            "created_at",
            "updated_at",
        ]
    }
    if user.role == "faculty" and user.id == classroom.owner_id:
        data["join_code"] = classroom.join_code
    return ClassroomResponse(**data)


def create_classroom(db, data, owner_id):
    for _ in range(5):
        classroom = Classroom(
            **data.model_dump(), owner_id=owner_id, join_code=generate_join_code()
        )
        db.add(classroom)
        try:
            db.flush()
            db.add(
                AuditLog(
                    actor_id=owner_id,
                    action="classroom.create",
                    target=str(classroom.id),
                )
            )
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            if unique_violation(exc, "uq_classrooms_join_code", "classrooms.join_code"):
                continue
            raise
        db.refresh(classroom)
        return classroom
    raise HTTPException(status_code=503, detail="Unable to create classroom; try again")


def join_classroom(db, code, student_id):
    # Lock the classroom row to serialize joins/deletion. The unique constraint is
    # the final concurrency guard even for write paths that do not acquire this lock.
    classroom = db.scalar(
        select(Classroom).where(Classroom.join_code == code).with_for_update()
    )
    if classroom is None:
        raise not_found()
    existing = db.scalar(
        select(ClassroomMembership.id).where(
            ClassroomMembership.classroom_id == classroom.id,
            ClassroomMembership.student_id == student_id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=409, detail="Already enrolled in this classroom"
        )
    db.add(ClassroomMembership(classroom_id=classroom.id, student_id=student_id))
    try:
        db.add(
            AuditLog(
                actor_id=student_id, action="classroom.join", target=str(classroom.id)
            )
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if unique_violation(
            exc,
            "uq_memberships_classroom_student",
            "classroom_memberships.classroom_id, classroom_memberships.student_id",
        ):
            raise HTTPException(
                status_code=409, detail="Already enrolled in this classroom"
            ) from None
        raise
    db.refresh(classroom)
    return classroom
