from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker
from tests.test_classrooms import classroom_api, create, enroll  # noqa: F401
from tests.test_auth import auth, register, login  # noqa: F401
from tests.test_assignments import PROGRAM
from app.models import User, Program
from app.models.mvp import Submission, RefreshSession, ResetToken
from app.core.security import hash_password, create_access_token
from app.services.sessions import digest, now
from app.worker import process_one, evaluate


def setup_lab(fixture):
    client, ids, engine = fixture
    room = create(client, ids).json()
    enroll(client, ids, room)
    item = client.post(
        f"/api/v1/classrooms/{room['id']}/assignments",
        headers=ids["owner"]["headers"],
        json={"title": "Week 1", "week_number": 1},
    ).json()
    result = client.post(
        f"/api/v1/assignments/{item['id']}/programs",
        headers=ids["owner"]["headers"],
        json=PROGRAM,
    ).json()
    program = result["programs"][0]
    assert (
        client.post(
            f"/api/v1/assignments/{item['id']}/publish", headers=ids["owner"]["headers"]
        ).status_code
        == 200
    )
    session = client.post(
        f"/api/v1/classrooms/{room['id']}/sessions",
        headers=ids["owner"]["headers"],
        json={"duration_minutes": 60},
    ).json()
    return client, ids, engine, room, item, program, session


def test_attendance_jobs_grading_progress_isolation(classroom_api):
    client, ids, engine, room, item, program, session = setup_lab(classroom_api)
    url = f"/api/v1/programs/{program['id']}"
    body = {
        "language": "Python",
        "code": "print(5)",
        "explanation": "I add the input numbers.",
        "kind": "submit",
    }
    assert (
        client.post(
            url + "/jobs", headers=ids["student"]["headers"], json=body
        ).status_code
        == 403
    )
    for _ in range(2):
        assert (
            client.post(
                f"/api/v1/sessions/{session['id']}/attend",
                headers=ids["student"]["headers"],
            ).status_code
            == 200
        )
    assert (
        client.post(
            url + "/jobs",
            headers=ids["student"]["headers"],
            json=body | {"explanation": ""},
        ).status_code
        == 422
    )
    queued = client.post(url + "/jobs", headers=ids["student"]["headers"], json=body)
    assert queued.status_code == 202, queued.text
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    executor = lambda settings, language, code, stdin: {
        "status": "ok",
        "stdout": "3" if stdin == "1 2" else "PRIVATE_OUTPUT_SENTINEL",
        "stderr": "",
    }
    assert process_one(factory, SimpleNamespace(), executor)
    result = client.get(
        "/api/v1/jobs/" + queued.json()["id"], headers=ids["student"]["headers"]
    )
    assert Decimal(str(result.json()["score"])) == Decimal("10.00")
    assert (
        "PRIVATE_" not in result.text
        and "grading_cases" not in result.text
        and "review_notes" not in result.text
    )
    assert (
        client.get(
            "/api/v1/jobs/" + queued.json()["id"], headers=ids["stranger"]["headers"]
        ).status_code
        == 404
    )
    progress = client.get(
        f"/api/v1/classrooms/{room['id']}/progress", headers=ids["student"]["headers"]
    ).json()[0]
    assert (
        progress["completed"] == 1
        and progress["marks_earned"] == 10
        and progress["attendance_percentage"] == 100
    )
    assert (
        client.get(
            f"/api/v1/classrooms/{room['id']}/integrity",
            headers=ids["student"]["headers"],
        ).status_code
        == 403
    )
    history = client.get(
        f"/api/v1/classrooms/{room['id']}/attendance", headers=ids["owner"]["headers"]
    ).json()
    assert len(history) == 1 and history[0]["status"] == "Present"
    assert (
        client.post(
            f"/api/v1/sessions/{session['id']}/end", headers=ids["owner"]["headers"]
        ).status_code
        == 200
    )
    assert (
        client.post(
            url + "/jobs", headers=ids["student"]["headers"], json=body
        ).status_code
        == 403
    )


def test_refresh_replay_logout_and_csrf(auth):
    client, settings, _ = auth
    settings.cookie_secure = False
    register(client)
    result = login(client)
    assert result.status_code == 200
    raw = client.cookies.get("labquest_refresh")
    assert client.post("/api/v1/auth/refresh").status_code == 403
    csrf = client.cookies.get("labquest_csrf")
    refreshed = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert refreshed.status_code == 200
    token = refreshed.json()["access_token"]
    csrf = client.cookies.get("labquest_csrf")
    replay = client.post(
        "/api/v1/auth/refresh",
        headers={
            "Cookie": f"labquest_refresh={raw}; labquest_csrf={csrf}",
            "X-CSRF-Token": csrf,
        },
    )
    assert replay.status_code == 401
    assert (
        client.get(
            "/api/v1/auth/me", headers={"Authorization": "Bearer " + token}
        ).status_code
        == 401
    )
    token = login(client).json()["access_token"]
    csrf = client.cookies.get("labquest_csrf")
    assert (
        client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf}).status_code
        == 204
    )
    assert (
        client.get(
            "/api/v1/auth/me", headers={"Authorization": "Bearer " + token}
        ).status_code
        == 401
    )


def test_password_reset_generic_single_use(auth):
    client, _, engine = auth
    register(client)
    first = client.post(
        "/api/v1/auth/forgot-password", json={"email": "student@example.edu"}
    )
    second = client.post(
        "/api/v1/auth/forgot-password", json={"email": "missing@example.edu"}
    )
    assert (
        first.status_code == second.status_code == 202 and first.json() == second.json()
    )
    raw = "test-only-recovery-token-" + ("x" * 40)
    with Session(engine) as db:
        user = db.scalar(select(User))
        db.add(
            ResetToken(
                user_id=user.id,
                token_hash=digest(raw),
                expires_at=now() + timedelta(minutes=30),
            )
        )
        db.commit()
    body = {"token": raw, "password": "New-test-password-2026!"}
    assert client.post("/api/v1/auth/reset-password", json=body).status_code == 200
    assert client.post("/api/v1/auth/reset-password", json=body).status_code == 400
    assert login(client, password=body["password"]).status_code == 200


def test_admin_permissions_and_faculty_provisioning(classroom_api):
    client, ids, engine = classroom_api
    with Session(engine) as db:
        user = db.get(User, ids["owner"]["id"])
        user.role = "admin"
        db.commit()
    headers = ids["owner"]["headers"]
    result = client.post(
        "/api/v1/admin/users",
        headers=headers,
        json={
            "full_name": "Faculty New",
            "email": "faculty.new@example.edu",
            "password": "Test-faculty-password-2026!",
            "role": "faculty",
        },
    )
    assert result.status_code == 201 and "password_hash" not in result.text
    assert (
        client.get("/api/v1/admin/users", headers=ids["student"]["headers"]).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "faculty.new@example.edu",
                "password": "Test-faculty-password-2026!",
            },
        ).status_code
        == 200
    )
    assert (
        client.patch(
            "/api/v1/admin/users/" + result.json()["id"],
            headers=headers,
            json={"is_active": False},
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "faculty.new@example.edu",
                "password": "Test-faculty-password-2026!",
            },
        ).status_code
        == 401
    )


def test_draft_privacy_and_validation(classroom_api):
    client, ids, _, _, _, program, _ = setup_lab(classroom_api)
    url = f"/api/v1/programs/{program['id']}/drafts"
    assert (
        client.put(
            url,
            headers=ids["student"]["headers"],
            json={
                "language": "Python",
                "code": "my private draft",
                "paste_events": [
                    {"timestamp": "now", "characters": "not-number", "lines": 1}
                ],
            },
        ).status_code
        == 422
    )
    assert (
        client.put(
            url,
            headers=ids["student"]["headers"],
            json={"language": "Python", "code": "my private draft"},
        ).status_code
        == 200
    )
    assert "my private draft" in client.get(url, headers=ids["student"]["headers"]).text
    assert client.get(url, headers=ids["stranger"]["headers"]).status_code == 404


def test_sensitive_rate_limit(auth):
    client, _, _ = auth
    for _ in range(20):
        assert (
            client.post(
                "/api/v1/auth/forgot-password", json={"email": "missing@example.edu"}
            ).status_code
            == 202
        )
    assert (
        client.post(
            "/api/v1/auth/forgot-password", json={"email": "missing@example.edu"}
        ).status_code
        == 429
    )


def test_email_bound_invitation_single_use(classroom_api):
    client, ids, _ = classroom_api
    room = create(client, ids).json()
    response = client.post(
        f"/api/v1/classrooms/{room['id']}/invitations",
        headers=ids["owner"]["headers"],
        json={"email": "student@example.edu"},
    )
    assert (
        response.status_code == 201
        and response.json()["email_delivery_configured"] is False
    )
    from urllib.parse import urlsplit, parse_qs

    token = parse_qs(urlsplit(response.json()["invitation_url"]).query)["token"][0]
    assert (
        client.post(
            "/api/v1/invitations/accept",
            headers=ids["stranger"]["headers"],
            json={"token": token},
        ).status_code
        == 400
    )
    result = client.post(
        "/api/v1/invitations/accept",
        headers=ids["student"]["headers"],
        json={"token": token},
    )
    assert result.status_code == 200
    assert (
        client.post(
            "/api/v1/invitations/accept",
            headers=ids["student"]["headers"],
            json={"token": token},
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/v1/classrooms/" + room["id"], headers=ids["student"]["headers"]
        ).status_code
        == 200
    )


def test_deadline_notifications_and_worker_health(classroom_api):
    from app.worker import maintenance
    from app.models import Assignment
    from app.models.mvp import Notification, AcademicSetting

    client, ids, engine, room, item, program, session = setup_lab(classroom_api)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as db:
        row = db.scalar(select(Assignment))
        row.deadline = now() + timedelta(hours=1)
        db.commit()
    settings = SimpleNamespace(smtp_host="", smtp_sender="")
    maintenance(factory, settings)
    maintenance(factory, settings)
    with factory() as db:
        assert db.scalar(select(AcademicSetting).where(AcademicSetting.key == "worker"))
        rows = db.scalars(
            select(Notification).where(Notification.dedupe_key.is_not(None))
        ).all()
        assert len(rows) == 1


def test_execution_fails_closed_without_resource_enforcement():
    from unittest.mock import patch
    from app.services.sandbox import execute_code

    settings = SimpleNamespace(docker_host="unix:///missing", sandbox_image="unused")
    with (
        patch("app.services.sandbox.runtime_support", return_value=False),
        patch("app.services.sandbox.subprocess.Popen") as start,
    ):
        result = execute_code(settings, "Python", "print(5)", "")
        assert result["status"] == "sandbox_error"
        start.assert_not_called()


def test_unavailable_execution_never_records_a_grade():
    submission = SimpleNamespace(kind="submit", language="Python", code="print(1)")
    cases = [
        SimpleNamespace(
            input="private-input",
            expected_output="private-answer",
            visibility="private",
            marks=Decimal("10"),
        )
    ]
    result, score, possible = evaluate(
        SimpleNamespace(),
        submission,
        cases,
        lambda *args: {"status": "sandbox_error", "stdout": "", "stderr": ""},
    )
    assert result["status"] == "sandbox_error" and score is None and possible is None
    assert "private-input" not in str(result) and "private-answer" not in str(result)


def test_no_absence_before_enrollment(classroom_api):
    from app.models.mvp import LabSession

    client, ids, engine, room, item, program, session = setup_lab(classroom_api)
    with Session(engine) as db:
        db.add(
            LabSession(
                classroom_id=__import__("uuid").UUID(room["id"]),
                starts_at=now() - timedelta(days=5),
                ends_at=now() - timedelta(days=4),
                deadline=now() - timedelta(days=4),
                carry_forward=True,
            )
        )
        db.commit()
    rows = client.get(
        f"/api/v1/classrooms/{room['id']}/attendance", headers=ids["student"]["headers"]
    ).json()
    assert len(rows) == 1 and rows[0]["status"] == "Not yet attended"


def test_grading_and_integrity_are_frozen_on_queue(classroom_api):
    from app.models.assignment import TestCase
    from app.models.mvp import Draft
    client, ids, engine, room, item, program, session = setup_lab(classroom_api)
    headers = ids['student']['headers']
    assert client.post(f"/api/v1/sessions/{session['id']}/attend", headers=headers).status_code == 200
    url = f"/api/v1/programs/{program['id']}"
    assert client.put(url + '/drafts', headers=headers, json={'language':'Python', 'code':'original draft'}).status_code == 200
    queued = client.post(url + '/jobs', headers=headers, json={'kind':'submit','language':'Python','code':'print(3)','explanation':'Add the numbers.'})
    assert queued.status_code == 202
    from uuid import UUID
    with Session(engine) as db:
        attempt = db.get(Submission, UUID(queued.json()['id']))
        original_cases = attempt.grading_cases.copy()
        original_context = attempt.integrity_context.copy()
        for case in db.scalars(select(TestCase)):
            case.expected_output = 'edited after queue'
        for draft in db.scalars(select(Draft)):
            draft.snapshots = [{'code':'later edit'}]
        db.commit()
        db.refresh(attempt)
        assert attempt.grading_cases == original_cases
        assert attempt.integrity_context == original_context
        assert 'edited after queue' not in str(attempt.grading_cases)
    own = client.get('/api/v1/jobs/' + queued.json()['id'], headers=headers)
    assert 'integrity_context' not in own.text and 'grading_cases' not in own.text


def test_service_status_safe_unavailable(classroom_api):
    client, ids, engine = classroom_api
    response = client.get('/api/v1/service-status', headers=ids['student']['headers'])
    assert response.status_code == 200
    assert response.json()['execution_available'] is False
    assert 'Docker' not in response.text and 'DATABASE_URL' not in response.text


def test_recent_results_are_student_scoped(classroom_api):
    client, ids, engine, room, item, program, session = setup_lab(classroom_api)
    url = f"/api/v1/classrooms/{room['id']}/recent-results"
    assert client.get(url, headers=ids['stranger']['headers']).status_code == 404
    assert client.get(url, headers=ids['student']['headers']).json() == []
    assert client.get(url, headers=ids['owner']['headers']).json() == []
