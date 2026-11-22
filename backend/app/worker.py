"""PostgreSQL-backed execution worker. Run separately from the HTTP API."""

from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
import logging
import time
from sqlalchemy import select
from app.core.config import get_settings
from app.db.session import build_engine, build_session_factory
from app.models import Program, Assignment, ClassroomMembership
from app.models.mvp import Submission, Notification
from app.models.assignment import TestCase
from app.services.sessions import now, aware
from app.services.sandbox import execute_code, runtime_support


def normalize_output(value):
    return "\n".join(
        line.rstrip() for line in value.replace("\r\n", "\n").splitlines()
    ).rstrip()


def evaluate(settings, submission, cases, executor=execute_code):
    if submission.kind == "run":
        return (
            executor(settings, submission.language, submission.code, submission.stdin),
            None,
            None,
        )
    score = Decimal(0)
    possible = sum((case.marks for case in cases), Decimal(0))
    results = []
    started = time.monotonic()
    for number, case in enumerate(cases, 1):
        result = (
            executor(settings, submission.language, submission.code, case.input)
            if time.monotonic() - started < 120
            else {"status": "time_limit", "stdout": "", "stderr": ""}
        )
        if result.get("status") in ["sandbox_error", "runner_error"]:
            return (
                {
                    "status": "sandbox_error",
                    "detail": "Execution unavailable: enforceable sandbox resources are required. No grade was recorded.",
                },
                None,
                None,
            )
        passed = result["status"] == "ok" and normalize_output(
            result["stdout"]
        ) == normalize_output(case.expected_output)
        if passed:
            score += case.marks
        # Private inputs, expected/actual outputs and runtime errors are deliberately absent.
        entry = {
            "number": number,
            "visibility": case.visibility,
            "passed": passed,
            "status": result["status"],
            "marks": str(case.marks if passed else Decimal(0)),
        }
        if case.visibility == "public":
            entry.update(
                input=case.input,
                expected_output=case.expected_output,
                stdout=result.get("stdout", ""),
                stderr=result.get("stderr", ""),
            )
        results.append(entry)
    return (
        {"tests": results, "passed": all(item["passed"] for item in results)},
        score,
        possible,
    )


def process_one(factory, settings, executor=execute_code):
    with factory() as db:
        stale = db.scalars(
            select(Submission)
            .where(
                Submission.status == "running",
                Submission.started_at < now() - timedelta(minutes=10),
            )
            .with_for_update(skip_locked=True)
        ).all()
        for row in stale:
            row.status = "error"
            row.results = {"detail": "Worker interrupted; retry this attempt"}
            row.finished_at = now()
        row = db.scalar(
            select(Submission)
            .where(Submission.status == "queued")
            .order_by(Submission.created_at)
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        if not row:
            db.commit()
            return False
        row.status = "running"
        row.started_at = now()
        db.commit()
        submission_id = row.id
        cases = [
            SimpleNamespace(**(case | {"marks": Decimal(case["marks"])}))
            for case in row.grading_cases
        ]
        try:
            if row.kind == "submit" and not cases:
                raise ValueError("No grading cases")
            result, score, possible = evaluate(settings, row, cases, executor)
            row.results = result
            row.score = score
            row.possible = possible
            row.status = (
                "error"
                if result.get("status") in ["sandbox_error", "runner_error"]
                else "completed"
            )
            row.finished_at = now()
            db.add(
                Notification(
                    user_id=row.student_id,
                    message="Your code "
                    + ("evaluation" if row.kind == "submit" else "run")
                    + " is ready.",
                    link=f"/workspace/{row.program_id}",
                )
            )
            db.commit()
        except Exception:
            # Worker fault boundary: rollback and safe error, never disclose private case values.
            db.rollback()
            row = db.get(Submission, submission_id)
            row.status = "error"
            row.finished_at = now()
            row.results = {
                "detail": "Evaluation service error; retry or contact faculty"
            }
            db.commit()
            logging.getLogger(__name__).error(
                "Evaluation job failed (private details suppressed)"
            )
    return True


def maintenance(factory, settings):
    from app.models import User
    from app.models.mvp import AcademicSetting
    from app.services.mail import send_mail
    from sqlalchemy import or_

    with factory() as db:
        heartbeat = db.get(AcademicSetting, "worker")
        if heartbeat is None:
            heartbeat = AcademicSetting(key="worker")
            db.add(heartbeat)
        heartbeat.value = {"timestamp": now().isoformat(), "execution_ready":runtime_support(settings)}
        upcoming = db.scalars(
            select(Assignment).where(
                Assignment.status == "published",
                Assignment.deadline.is_not(None),
                Assignment.deadline <= now() + timedelta(hours=24),
                Assignment.deadline >= now() - timedelta(days=1),
            )
        ).all()
        for assignment in upcoming:
            phase = "passed" if aware(assignment.deadline) < now() else "approaching"
            key = f"deadline:{assignment.id}:{assignment.deadline.isoformat()}:{phase}"
            for student_id in db.scalars(
                select(ClassroomMembership.student_id).where(
                    ClassroomMembership.classroom_id == assignment.classroom_id
                )
            ):
                if not db.scalar(
                    select(Notification.id).where(
                        Notification.user_id == student_id,
                        Notification.dedupe_key == key,
                    )
                ):
                    db.add(
                        Notification(
                            user_id=student_id,
                            message="Assignment deadline " + phase,
                            link=f"/assignments/{assignment.id}",
                            dedupe_key=key,
                        )
                    )
        db.commit()
        if settings.smtp_host and settings.smtp_sender:
            notice = db.scalar(
                select(Notification)
                .where(
                    Notification.emailed_at.is_(None),
                    Notification.email_attempts < 3,
                    or_(
                        Notification.next_email_at.is_(None),
                        Notification.next_email_at <= now(),
                    ),
                )
                .order_by(Notification.created_at)
                .with_for_update(skip_locked=True)
                .limit(1)
            )
            if notice:
                user = db.get(User, notice.user_id)
                notice.email_attempts += 1
                if (
                    user
                    and user.is_active
                    and send_mail(
                        settings,
                        user.email,
                        "LabQuest notification",
                        notice.message + "\n" + settings.public_origin + notice.link,
                    )
                ):
                    notice.emailed_at = now()
                else:
                    notice.next_email_at = now() + timedelta(minutes=5)
                db.commit()


def main():
    settings = get_settings()
    engine = build_engine(settings)
    factory = build_session_factory(engine)
    last_maintenance = 0
    try:
        while True:
            if time.monotonic() - last_maintenance > 30:
                maintenance(factory, settings)
                last_maintenance = time.monotonic()
            if not process_one(factory, settings):
                time.sleep(1)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
