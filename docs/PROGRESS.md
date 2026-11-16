# LabQuest completion checklist

Updated 17 November 2026. Source main: `3e57e604e11309c3bba0bafb415ecafec1d4b311`.
This is a partial Priority 1 delivery, not a completed application.

## Priority 1 — audit and existing API issues

- [x] Retrieve existing repository and inspect architecture, routes, models,
  migrations, frontend pages, authentication, dependencies and tests.
- [x] Record technical audit before implementation changes.
- [x] Independently rerun the baseline: 76 backend tests passed.
- [x] Verify frontend baseline: five preview-check scripts, build and lint passed.
- [x] Reproduce hidden visibility failure with an HTTP API regression: before fix,
  `hidden` returned 422; legacy `private` login-to-assignment workflow passed.
- [x] Accept `hidden` as a documented alias for stored/returned `private`.
  Existing schema, rows, clients and migration head remain compatible.
- [x] Verify faculty reads all cases, students read only public cases, hidden-only
  assignments expose no test inputs/outputs, and reference solutions remain private.
- [x] Exercise real `/auth/login` tokens through `/auth/me`, classroom joining,
  assignment listing/details, editing, republishing and permission failures.
- [x] Verify malformed, missing, duplicate-prefix and expired tokens return 401.
- [x] Backend after change: **83 passed**, 1 dependency deprecation warning, 9.20s.
- [x] Diagnostic script syntax and `--help` checked; diff whitespace check passed.
- [ ] Identify the cause of the user's original local 401. Not reproduced by the
  repository workflow; requires local request/server evidence. The diagnostic
  script has not been run against the user's server.
- [ ] Faculty review of real cases temporarily created as public (no real data
  was accessed or changed).
- [ ] Live PostgreSQL migration/API/concurrency checks (no server available here).

Test environment: Python 3.12; FastAPI 0.163.1; SQLAlchemy 2.0.57;
Pydantic 2.14.3; Alembic 1.20.1; PyJWT 2.15.1; pytest 9.2.0; httpx 0.28.1.
Installed from the repository's existing dependency ranges. No dependency changes.
Warning: the installed Starlette version deprecates its httpx TestClient adapter;
the suite still passes. The tests use SQLite, not a substituted production database.

## Blocker evidence needed

Run `backend/scripts/diagnose_student_auth.py` with the existing local API running.
It prompts privately for student credentials and prints status codes and counts.
If `/auth/me` succeeds but assignment listing returns 401, provide that redacted
output plus the original request URL, response body and Authorization header shape
(replace the token with `<redacted>`). Never share credentials or `.env` files.
If every request succeeds, compare the original client against the fresh Bearer
header and token expiry; success alone does not prove the historical cause.

The handoff explicitly gates new features on resolving both reported issues.
Priority 2 onward remains pending while the original 401 is unresolved.

## Priority 2 — frontend/backend integration

- [ ] Shared API client, persistent authentication, expiry handling, protected routes.
- [ ] Existing login/registration and classroom create/join/list/detail screens.
- [ ] Weekly assignment creation, program editing, public/hidden tests, publication.
- [ ] Real dashboard and assignment detail data, loading/empty/error states.

## Priority 3 — sessions and evaluation

- [ ] Sessions, start/end/duration, student eligibility, attendance/history/uniqueness.
- [ ] Docker sandbox worker, Redis queue, bounded execution and cleanup.
- [ ] C, C++, Java and Python compilation/run/error/timeout tests.
- [ ] Independent grading service, weighted scoring, output comparison policy.
- [ ] Run/Submit APIs and existing Monaco workspace integration.

## Priority 4 — records and management

- [ ] Persistent language-specific drafts, attempts and submission history.
- [ ] Student completion, progress and actual marks.
- [ ] Faculty analytics, individual performance, attendance and safe CSV export.
- [ ] Admin provisioning, roles, user management, academic setup and monitoring.

## Priority 5 — acceptance

- [ ] Rate limiting, resource limits, auth lifecycle and security regression checks.
- [ ] Live PostgreSQL and browser end-to-end faculty-to-student workflow.
- [ ] Docker isolation/failure tests and reliability checks.
- [ ] Local runbook, Compose, CI and production configuration templates.
- [ ] Antigravity collaboration if an accessible workspace becomes available.

Deployment is prohibited. No application has been deployed or made public.
