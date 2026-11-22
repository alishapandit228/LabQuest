import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, func, update
from app.api.routes.classrooms import Database, Authenticated, Faculty, Student
from app.api.dependencies import require_role
from fastapi import Depends
from typing import Annotated
from app.models import User, Classroom, ClassroomMembership, Assignment, Program
from app.models.mvp import (
    LabSession,
    Attendance,
    Draft,
    Submission,
    Notification,
    AuditLog,
    AcademicSetting,
    RefreshSession,
)
from app.schemas.auth import RegisterInput, UserResponse
from app.core.security import hash_password
from app.services.sessions import now, aware
from app.services.classrooms import owned_classroom, visible_classroom
from app.services.assignments import get_assignment, serialize

router = APIRouter(tags=["portal"])
Admin = Annotated[User, Depends(require_role("admin"))]


def audit(db, user, action, target):
    db.add(AuditLog(actor_id=user.id, action=action, target=str(target)))


def notify_class(db, classroom_id, message, link):
    for user_id in db.scalars(
        select(ClassroomMembership.student_id).where(
            ClassroomMembership.classroom_id == classroom_id
        )
    ):
        db.add(Notification(user_id=user_id, message=message, link=link))


def program_access(db, program_id, user):
    program = db.get(Program, program_id)
    if not program:
        raise HTTPException(404, "Program not found")
    assignment = get_assignment(db, program.assignment_id, user)
    return program, assignment


def session_access(db, session_id, user, owner=False):
    session = db.get(LabSession, session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    (
        owned_classroom(db, session.classroom_id, user.id)
        if owner
        else visible_classroom(db, session.classroom_id, user)
    )
    return session


def active_session(db, classroom_id):
    return db.scalar(
        select(LabSession).where(
            LabSession.classroom_id == classroom_id,
            LabSession.ends_at.is_(None),
            LabSession.deadline > now(),
        )
    )


class SessionInput(BaseModel):
    duration_minutes: int = Field(default=120, ge=1, le=480)
    carry_forward: bool = True


@router.post("/classrooms/{classroom_id}/sessions", status_code=201)
def start_session(classroom_id: UUID, data: SessionInput, db: Database, user: Faculty):
    owned_classroom(db, classroom_id, user.id)
    previous = db.scalars(
        select(LabSession).where(
            LabSession.classroom_id == classroom_id, LabSession.ends_at.is_(None)
        )
    ).all()
    for session in previous:
        if aware(session.deadline) > now():
            raise HTTPException(409, "A session is already active")
        session.ends_at = session.deadline
    db.flush()
    session = LabSession(
        classroom_id=classroom_id,
        deadline=now() + timedelta(minutes=data.duration_minutes),
        carry_forward=data.carry_forward,
    )
    db.add(session)
    db.flush()
    notify_class(db, classroom_id, "A lab session is active.", "/attendance")
    audit(db, user, "session.start", session.id)
    db.commit()
    db.refresh(session)
    return session


@router.get("/classrooms/{classroom_id}/sessions")
def sessions(classroom_id: UUID, db: Database, user: Authenticated):
    visible_classroom(db, classroom_id, user)
    return db.scalars(
        select(LabSession)
        .where(LabSession.classroom_id == classroom_id)
        .order_by(LabSession.starts_at.desc())
        .limit(100)
    ).all()


@router.post("/sessions/{session_id}/end")
def end_session(session_id: UUID, db: Database, user: Faculty):
    session = session_access(db, session_id, user, owner=True)
    session.ends_at = now()
    audit(db, user, "session.end", session.id)
    db.commit()
    return {"detail": "Session ended"}


@router.post("/sessions/{session_id}/attend")
def attend(session_id: UUID, db: Database, user: Student):
    session = session_access(db, session_id, user)
    # Serialize attendance checks with other attendance requests on this session.
    session = db.scalar(
        select(LabSession)
        .where(LabSession.id == session_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if session.ends_at or aware(session.deadline) <= now():
        raise HTTPException(409, "This session is not active")
    row = db.scalar(
        select(Attendance).where(
            Attendance.session_id == session_id, Attendance.student_id == user.id
        )
    )
    if row is None:
        row = Attendance(session_id=session_id, student_id=user.id)
        db.add(row)
        db.commit()
        db.refresh(row)
    return {
        "id": row.id,
        "attended_at": row.attended_at,
        "detail": "Attendance recorded from authenticated session participation",
    }


@router.get("/classrooms/{classroom_id}/attendance")
def attendance_history(classroom_id: UUID, db: Database, user: Authenticated):
    visible_classroom(db, classroom_id, user)
    history = db.scalars(
        select(LabSession)
        .where(LabSession.classroom_id == classroom_id)
        .order_by(LabSession.starts_at.desc())
        .limit(100)
    ).all()
    member_query = (
        select(User, ClassroomMembership.joined_at)
        .join(ClassroomMembership, ClassroomMembership.student_id == User.id)
        .where(ClassroomMembership.classroom_id == classroom_id)
    )
    if user.role != "faculty":
        member_query = member_query.where(User.id == user.id)
    members = db.execute(member_query).all()
    result = []
    for session in history:
        present = set(
            db.scalars(
                select(Attendance.student_id).where(Attendance.session_id == session.id)
            )
        )
        ended = bool(session.ends_at) or aware(session.deadline) <= now()
        for member, joined_at in members:
            if aware(session.ends_at or session.deadline) < aware(joined_at):
                continue
            result.append(
                {
                    "session_id": session.id,
                    "starts_at": session.starts_at,
                    "student_id": member.id,
                    "student_name": member.full_name,
                    "status": "Present"
                    if member.id in present
                    else "Absent"
                    if ended
                    else "Not yet attended",
                }
            )
    return result


@router.get("/programs/{program_id}")
def program_detail(program_id: UUID, db: Database, user: Authenticated):
    program, assignment = program_access(db, program_id, user)
    result = serialize(db, assignment, user).model_dump()
    result["programs"] = [
        item for item in result["programs"] if item["id"] == program_id
    ]
    result["active_session"] = active_session(db, assignment.classroom_id)
    return result


class PasteEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timestamp: str = Field(max_length=40)
    characters: int = Field(ge=0, le=100000)
    lines: int = Field(ge=0, le=100000)


class Snapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timestamp: str = Field(max_length=40)
    code: str = Field(max_length=100000)
    language: Literal["C", "C++", "Java", "Python"]


class DraftInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: Literal["C", "C++", "Java", "Python"]
    code: str = Field(max_length=100000)
    snapshots: list[Snapshot] = Field(default_factory=list, max_length=10)
    paste_events: list[PasteEvent] = Field(default_factory=list, max_length=20)


@router.get("/programs/{program_id}/drafts")
def drafts(program_id: UUID, db: Database, user: Student):
    program_access(db, program_id, user)
    return db.scalars(
        select(Draft).where(Draft.program_id == program_id, Draft.student_id == user.id)
    ).all()


@router.put("/programs/{program_id}/drafts")
def save_draft(program_id: UUID, data: DraftInput, db: Database, user: Student):
    program, _ = program_access(db, program_id, user)
    if data.language not in program.allowed_languages:
        raise HTTPException(422, "Language is not permitted")
    # One lock per user serializes first-time upserts across browser tabs.
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    row = db.scalar(
        select(Draft).where(
            Draft.program_id == program_id,
            Draft.student_id == user.id,
            Draft.language == data.language,
        )
    )
    if not row:
        row = Draft(student_id=user.id, program_id=program_id, language=data.language)
        db.add(row)
    row.code = data.code
    # Only bounded, typed metadata is accepted; arbitrary content is never kept as paste metadata.
    row.paste_events = [event.model_dump() for event in data.paste_events]
    row.snapshots = [snapshot.model_dump() for snapshot in data.snapshots]
    db.commit()
    db.refresh(row)
    return {"updated_at": row.updated_at}


class CodeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: Literal["C", "C++", "Java", "Python"]
    code: str = Field(min_length=1, max_length=100000)
    stdin: str = Field(default="", max_length=10000)
    explanation: str = Field(default="", max_length=10000)
    kind: Literal["run", "submit"]


@router.post("/programs/{program_id}/jobs", status_code=202)
def queue_job(program_id: UUID, data: CodeInput, db: Database, user: Student):
    program, assignment = program_access(db, program_id, user)
    if data.language not in program.allowed_languages:
        raise HTTPException(422, "Language is not permitted")
    if data.kind == "submit" and not data.explanation.strip():
        raise HTTPException(422, "An explanation is required")
    session = active_session(db, assignment.classroom_id)
    if not session:
        raise HTTPException(403, "An active lab session is required")
    db.refresh(session, with_for_update=True)
    if session.ends_at or aware(session.deadline) <= now():
        raise HTTPException(403, "The lab session has ended")
    if not db.scalar(
        select(Attendance.id).where(
            Attendance.session_id == session.id, Attendance.student_id == user.id
        )
    ):
        raise HTTPException(
            403, "Attend the active lab session before running or submitting"
        )
    if (
        assignment.deadline
        and aware(assignment.deadline) <= now()
        and not session.carry_forward
    ):
        raise HTTPException(403, "Assignment deadline has passed")
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    pending = db.scalar(
        select(func.count())
        .select_from(Submission)
        .where(
            Submission.student_id == user.id,
            Submission.status.in_(["queued", "running"]),
        )
    )
    if pending >= 2:
        raise HTTPException(429, "Wait for your current jobs to finish")
    row = Submission(
        student_id=user.id,
        program_id=program_id,
        session_id=session.id,
        **data.model_dump(),
    )
    if data.kind == "submit":
        from app.models.assignment import TestCase

        row.grading_cases = [
            {
                "input": case.input,
                "expected_output": case.expected_output,
                "visibility": case.visibility,
                "marks": str(case.marks),
            }
            for case in db.scalars(
                select(TestCase)
                .where(TestCase.program_id == program_id)
                .order_by(TestCase.id)
            )
        ]
    row.integrity_context = [
        {
            "language": draft.language,
            "snapshots": draft.snapshots,
            "paste_events": draft.paste_events,
        }
        for draft in db.scalars(
            select(Draft).where(
                Draft.program_id == program_id, Draft.student_id == user.id
            )
        )
    ]
    db.add(row)
    db.flush()
    audit(db, user, "code." + data.kind, row.id)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "status": row.status}


def submission_access(db, submission_id, user):
    row = db.get(Submission, submission_id)
    if not row:
        raise HTTPException(404, "Submission not found")
    program, assignment = program_access(db, row.program_id, user)
    if user.role == "student" and row.student_id != user.id:
        raise HTTPException(404, "Submission not found")
    return row


def submission_json(row, faculty=False):
    data = {
        key: getattr(row, key)
        for key in [
            "id",
            "student_id",
            "program_id",
            "language",
            "kind",
            "status",
            "score",
            "possible",
            "results",
            "explanation",
            "created_at",
            "finished_at",
        ]
    }
    if faculty:
        data.update(
            code=row.code,
            review_notes=row.review_notes,
            review_status=row.review_status,
            alerts_examined=row.alerts_examined,
        )
    return data


@router.get("/jobs/{submission_id}")
def job(submission_id: UUID, db: Database, user: Authenticated):
    return submission_json(
        submission_access(db, submission_id, user), user.role == "faculty"
    )


@router.get("/programs/{program_id}/submissions")
def submissions(program_id: UUID, db: Database, user: Authenticated):
    program_access(db, program_id, user)
    query = select(Submission).where(Submission.program_id == program_id)
    if user.role == "student":
        query = query.where(Submission.student_id == user.id)
    return [
        submission_json(row, user.role == "faculty")
        for row in db.scalars(query.order_by(Submission.created_at.desc()).limit(100))
    ]


class ReviewInput(BaseModel):
    notes: str = Field(max_length=5000)
    alerts_examined: bool = False
    status: Literal["Pending", "Under Review", "Reviewed"]


@router.patch("/jobs/{submission_id}/review")
def review(submission_id: UUID, data: ReviewInput, db: Database, user: Faculty):
    row = submission_access(db, submission_id, user)
    row.alerts_examined = data.alerts_examined
    row.review_notes = data.notes
    row.review_status = data.status
    audit(db, user, "integrity.review", row.id)
    db.commit()
    return {"detail": "Review updated; no automatic penalties applied"}


@router.get("/classrooms/{classroom_id}/integrity")
def integrity(classroom_id: UUID, db: Database, user: Faculty):
    owned_classroom(db, classroom_id, user.id)
    rows = db.scalars(
        select(Submission)
        .join(Program)
        .join(Assignment)
        .where(Assignment.classroom_id == classroom_id, Submission.kind == "submit")
        .order_by(Submission.created_at.desc())
        .limit(100)
    ).all()
    return [
        submission_json(row, True)
        | {
            "student_name": db.get(User, row.student_id).full_name,
            "program_title": db.get(Program, row.program_id).title,
            "draft_activity": row.integrity_context,
        }
        for row in rows
    ]


def progress_for(db, classroom_id, student):
    assigned = db.scalars(
        select(Program)
        .join(Assignment)
        .where(
            Assignment.classroom_id == classroom_id, Assignment.status == "published"
        )
    ).all()
    attempts = db.scalars(
        select(Submission)
        .join(Program)
        .join(Assignment)
        .where(
            Assignment.classroom_id == classroom_id,
            Submission.student_id == student.id,
            Submission.kind == "submit",
            Submission.status == "completed",
        )
    ).all()
    best = {}
    for attempt in attempts:
        if attempt.program_id not in best or (attempt.score or 0) > (
            best[attempt.program_id].score or 0
        ):
            best[attempt.program_id] = attempt
    completed = sum(
        1 for p in assigned if p.id in best and best[p.id].score == best[p.id].possible
    )
    joined_at = db.scalar(
        select(ClassroomMembership.joined_at).where(
            ClassroomMembership.classroom_id == classroom_id,
            ClassroomMembership.student_id == student.id,
        )
    )
    eligible = func.coalesce(LabSession.ends_at, LabSession.deadline) >= joined_at
    total_sessions = db.scalar(
        select(func.count())
        .select_from(LabSession)
        .where(LabSession.classroom_id == classroom_id, eligible)
    )
    attended = db.scalar(
        select(func.count())
        .select_from(Attendance)
        .join(LabSession)
        .where(
            LabSession.classroom_id == classroom_id,
            Attendance.student_id == student.id,
            eligible,
        )
    )
    return {
        "student_id": student.id,
        "student_name": student.full_name,
        "assigned": len(assigned),
        "completed": completed,
        "pending": len(assigned) - completed,
        "failed_attempts": sum(1 for a in attempts if a.score != a.possible),
        "completion_percentage": round(completed / len(assigned) * 100)
        if assigned
        else 0,
        "attendance_percentage": round(attended / total_sessions * 100)
        if total_sessions
        else 0,
        "marks_earned": sum(
            float(best[p.id].score or 0) for p in assigned if p.id in best
        ),
        "xp": completed * 100,
        "badges": ["First program passed"] if completed else [],
        "programs": [
            {
                "id": p.id,
                "title": p.title,
                "status": "Completed"
                if p.id in best and best[p.id].score == best[p.id].possible
                else "In Progress"
                if p.id in best
                else "Not Started",
                "score": best[p.id].score if p.id in best else None,
                "possible": best[p.id].possible if p.id in best else p.marks,
            }
            for p in assigned
        ],
    }


@router.get("/classrooms/{classroom_id}/progress")
def progress(classroom_id: UUID, db: Database, user: Authenticated):
    visible_classroom(db, classroom_id, user)
    students = (
        db.scalars(
            select(User)
            .join(ClassroomMembership, ClassroomMembership.student_id == User.id)
            .where(ClassroomMembership.classroom_id == classroom_id)
        ).all()
        if user.role == "faculty"
        else [user]
    )
    return [progress_for(db, classroom_id, student) for student in students]


@router.get("/classrooms/{classroom_id}/report.csv")
def csv_report(classroom_id: UUID, db: Database, user: Faculty):
    rows = progress(classroom_id, db, user)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Student", "Assigned", "Completed", "Attendance %", "Marks"])
    for row in rows:
        name = row["student_name"]
        name = "'" + name if name.startswith(("=", "+", "-", "@", "\t", "\r")) else name
        writer.writerow(
            [
                name,
                row["assigned"],
                row["completed"],
                row["attendance_percentage"],
                row["marks_earned"],
            ]
        )
    return Response(
        output.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="labquest-progress.csv"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/notifications")
def notifications(db: Database, user: Authenticated):
    return db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
    ).all()


@router.post("/notifications/{notification_id}/read")
def read_notification(notification_id: UUID, db: Database, user: Authenticated):
    row = db.scalar(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == user.id
        )
    )
    if not row:
        raise HTTPException(404, "Notification not found")
    row.is_read = True
    db.commit()
    return {"detail": "Notification read"}


@router.get("/admin/users", response_model=list[UserResponse])
def admin_users(db: Database, user: Admin):
    return db.scalars(select(User).order_by(User.created_at.desc()).limit(500)).all()


@router.post("/admin/users", response_model=UserResponse, status_code=201)
def admin_create(data: RegisterInput, db: Database, user: Admin):
    if db.scalar(select(User.id).where(User.email == str(data.email).lower())):
        raise HTTPException(409, "Account already exists")
    row = User(
        full_name=data.full_name,
        email=data.email,
        role=data.role,
        password_hash=hash_password(data.password.get_secret_value()),
    )
    db.add(row)
    db.flush()
    audit(db, user, "admin.user.create", row.id)
    db.commit()
    db.refresh(row)
    return row


class ActiveInput(BaseModel):
    is_active: bool


@router.patch("/admin/users/{user_id}", response_model=UserResponse)
def admin_active(user_id: UUID, data: ActiveInput, db: Database, user: Admin):
    row = db.get(User, user_id)
    if not row:
        raise HTTPException(404, "User not found")
    if row.role == "admin":
        raise HTTPException(409, "Administrator accounts cannot be deactivated here")
    row.is_active = data.is_active
    if not row.is_active:
        db.execute(
            update(RefreshSession)
            .where(RefreshSession.user_id == row.id)
            .values(revoked=True)
        )
    audit(db, user, "admin.user.active", row.id)
    db.commit()
    db.refresh(row)
    return row


@router.get("/admin/overview")
def admin_overview(request: Request, db: Database, user: Admin):
    heartbeat = db.get(AcademicSetting, "worker")
    return {
        "worker": "ready"
        if heartbeat
        and (
            now() - datetime.fromisoformat(heartbeat.value["timestamp"])
        ).total_seconds()
        < 180
        else "unavailable",
        "smtp_configured": bool(request.app.state.settings.smtp_host),
        "execution_ready": bool(heartbeat and heartbeat.value.get("execution_ready")),
        "users": db.scalar(select(func.count()).select_from(User)),
        "classrooms": db.scalar(select(func.count()).select_from(Classroom)),
        "queued_jobs": db.scalar(
            select(func.count())
            .select_from(Submission)
            .where(Submission.status == "queued")
        ),
        "database": "ready",
    }


@router.get("/admin/classrooms")
def admin_classrooms(db: Database, user: Admin):
    rows = db.scalars(select(Classroom).limit(500)).all()
    return [
        {key: getattr(row, key) for key in ["id", "name", "subject", "owner_id"]}
        for row in rows
    ]


@router.get("/admin/audit")
def admin_audit(db: Database, user: Admin):
    return db.scalars(
        select(AuditLog).order_by(AuditLog.created_at.desc()).limit(200)
    ).all()


@router.get("/admin/settings")
def settings_list(db: Database, user: Admin):
    return db.scalars(select(AcademicSetting)).all()


class SettingInput(BaseModel):
    departments: list[str] = Field(default_factory=list, max_length=50)
    semesters: list[str] = Field(default_factory=list, max_length=20)


@router.put("/admin/settings")
def settings_update(data: SettingInput, db: Database, user: Admin):
    row = db.get(AcademicSetting, "academic")
    if not row:
        row = AcademicSetting(key="academic")
        db.add(row)
    row.value = data.model_dump()
    audit(db, user, "admin.settings", "academic")
    db.commit()
    return data


@router.get("/service-status")
def service_status(db: Database, user: Authenticated):
    heartbeat = db.get(AcademicSetting, "worker")
    available = bool(
        heartbeat
        and heartbeat.value.get("execution_ready")
        and (
            now() - datetime.fromisoformat(heartbeat.value["timestamp"])
        ).total_seconds()
        < 180
    )
    return {
        "execution_available": available,
        "detail": "Execution ready"
        if available
        else "Execution unavailable. An administrator must restore the execution service.",
    }


@router.get('/classrooms/{classroom_id}/recent-results')
def recent_results(classroom_id: UUID, db: Database, user: Authenticated):
    visible_classroom(db, classroom_id, user)
    query = select(Submission, Program.title).join(Program).join(Assignment).where(
        Assignment.classroom_id == classroom_id,
        Assignment.status == 'published',
    )
    if user.role == 'student':
        query = query.where(Submission.student_id == user.id)
    return [
        submission_json(row, user.role == 'faculty') | {'program_title': title}
        for row, title in db.execute(query.order_by(Submission.created_at.desc()).limit(5))
    ]
