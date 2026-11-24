# Validation report and completion checklist

Initial validation: 22 November 2026. Follow-up fixes and validation: 24 November 2026. Existing main was inspected and fast-forwarded to `4ef4679` before implementation. Earlier frontend architecture and Alembic revisions 0001–0004 were preserved; live routes now use integrated APIs instead of mock data. No public deployment was performed.

## Executed checks

| Check | Result |
| --- | --- |
| Backend native Python 3.12 pytest | 89 passed, 9 skipped |
| Backend Docker test target | 89 passed, 9 skipped |
| Separate PostgreSQL 18 migration test | 1 passed: 0004 → head → 0004 → head, preserves an existing user, no model drift |
| Fresh PostgreSQL upgrades | All revisions through 0008 applied successfully |
| Ruff E9/F63/F7/F82 | Passed (fatal/error checks; not a claim of all style rules) |
| Frontend oxlint | Passed |
| Vite production build | Passed |
| npm audit | Zero vulnerabilities |
| pip-audit runtime requirements | No known vulnerabilities found |
| Chromium E2E | 4 passed against Compose: portal workflow, account switch with and without cross-tab signaling, concurrent refresh/logout; execution-unavailable branch |
| Disposable PostgreSQL backup/restore | Passed: restored core table counts and migration revision match the source; original database preserved |
| Sandbox image build | Passed with HTTPS repositories, bounded timeouts and temporary cloud CA trust; compiler tools installed, UID 1000 |
| Runtime database privilege check | API is non-superuser, not owner-role member, cannot CREATE in public schema or access alembic_version |
| Docker Compose images/startup | Built and started DB, migrations, API, worker and frontend; sandbox image built |

Default skips are eight opt-in live sandbox checks and one opt-in PostgreSQL check. The PostgreSQL test was run separately. The sandbox checks cannot pass securely on this cloud host: Docker reports CPU/memory/PID controls unsupported and an actual requested constrained container sees unconstrained/inherited cgroups. No workaround was added to run student code without limits. Worker health is intentionally unhealthy for execution here; the portal stays usable.

This cloud intercepts dependency-registry TLS. Builds used a temporary local BuildKit secret containing the cloud CA bundle. No TLS verification was disabled, no certificate was committed, and the normal Dockerfiles use standard certificate validation. The user has reported successful Windows portal startup and administrator/classroom use. Windows sandbox build/execution and stock Docker Desktop acceptance still require verification.

## Coverage

Backend checks cover JWT validation and revocation, refresh rotation/replay/CSRF, reset single-use and generic recovery responses, account provisioning and roles, classroom CRUD/join/isolation, invitations/matching email/replay, assignment CRUD/reorder/publication/validation, student private-data redaction, attendance/idempotence/session gates, drafts and bounded metadata, frozen grading/review context, queue processing, weighted scoring/private feedback, progress and failed attempts, deadline notices, rate limits, safe unavailable execution and migration behavior.

Unit grading tests use an injected deterministic executor. They verify grading logic and redaction, **not sandbox isolation**. Separate opt-in Docker tests require real enforced controls; CI sets LABQUEST_REQUIRE_SANDBOX=1 to fail rather than silently skip on unsuitable runners.

The browser workflow covers administrator faculty provisioning, faculty classroom creation, student registration validation/login/refresh/protected routes, invalid and valid classroom joining, assignment/question/reference/public-private test creation, publication, session start/attendance, Monaco loading/typing/four-language switching, queued job reporting, no private-data leaks, faculty progress/review, student admin-route denial, visible API-outage errors and recovery, mobile overflow and logout. It explicitly checks safe unavailable execution and absence of invented grades/badges. Its supported-host branch exercises run/submit, stored marks and progress; that branch has **not** been accepted on this host.

Historical frontend scripts test preview fixtures and are not used as acceptance evidence for the live application. GitHub Actions has been configured; a successful remote run must be confirmed on GitHub after pushing.

## Remaining warnings and external acceptance

- Vite warns about the lazy Monaco editor chunk (~2.72 MB before gzip). Editor loading is separated from the initial application bundle; no warning suppression was added.
- FastAPI TestClient emits an httpx deprecation warning. Tests pass with the constrained versions; migration to the successor test transport can be addressed separately.
- Secure live four-language execution and end-to-end grading require a host with delegated cgroup v2 controls. Run the live sandbox suite and `python scripts/run_e2e.py` there before declaring execution complete.
- SMTP is optional and was not configured. Real recovery/invitation/notification delivery requires credentials and a delivery test. In-app notifications work independently.
- PowerShell setup commands were reviewed, but this Linux cloud is not a Windows Docker Desktop acceptance environment.
- Public DNS/TLS deployment, production backup/restore rehearsal, load benchmarks and independent penetration testing were not performed. No paid service was provisioned.

## Feature checklist

- [x] Real student registration and student/faculty/admin login, backend roles, refresh/revocation/logout, reset-token flow.
- [x] Live classrooms, memberships, join codes, email-bound invitation acceptance and faculty account provisioning.
- [x] Weekly assignments, private references/tests, publication validation, deadlines and student-safe question views.
- [x] Monaco four-language editor, per-language local/server drafts, solution explanation and attempt history.
- [x] Separate Docker worker, PostgreSQL queue, immutable weighted grading pipeline and safe result storage implemented.
- [ ] Secure execution and real grading acceptance certified on a resource-enforcing host.
- [x] Backend-verified active-session attendance, uniqueness, deadline/submission restrictions and carry-forward rules.
- [x] Real student/faculty progress, best-attempt marks, minimal XP/badge, CSV and manual integrity review.
- [x] Admin accounts/academic settings/classroom statistics/health/audit and in-app notifications.
- [ ] Real SMTP delivery accepted with operator credentials.
- [x] PostgreSQL migrations, least-privilege runtime role, Docker Compose, CI, setup/deployment/security documentation.
- [ ] Target Windows/VPS operational acceptance, TLS and backup/restore verification.

Follow-up regression tests reproduce the shared-cookie role mismatch and verify that changing accounts invalidates stale tabs immediately, that the fallback refresh path never retries a request as a different user, and that concurrent refreshes and logout coordinate across tabs. A disposable PostgreSQL pg_dump/pg_restore rehearsal compares users, classrooms, assignments, programs, submissions, attendance counts and Alembic revision in a separate generated database; it does not replace operator disaster-recovery testing.

The MVP is integrated and delivered for further acceptance, but the complete definition of done is **not yet met** because enforced live execution/grading and external operational checks remain blocked or unverified. No preview success is substituted for these checks.
