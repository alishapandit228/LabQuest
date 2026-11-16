# LabQuest technical audit — 17 November 2026

## Scope and evidence

Source: `alishapandit228/LabQuest`, main commit
`3e57e604e11309c3bba0bafb415ecafec1d4b311` (weekly assignments APIs).
All 98 tracked files were retrieved through the authorized GitHub connection.
The local repository is a source snapshot, not a clone of the remote commit history.
No production or deployment actions were performed.

This audit was completed before implementation changes. “Tested” below means the
specific checks described, not a claim of a production-ready or browser-tested system.

Baseline verification:

- Backend: `python -m pytest -q`: **76 passed** in 7.56 seconds.
- Frontend: all five `scripts/check-*.mjs` scripts passed.
- Frontend: `npm run build` and `npm run lint` exited successfully.
- Build warning: lazy Monaco chunk approximately 2.72 MB (700 KB gzip).
- Backend tests use isolated SQLite, not live PostgreSQL. PostgreSQL DDL is also
  compiled offline. PostgreSQL locks/concurrency are not established by those tests.
- No Docker or PostgreSQL executable was found in this environment.
- No direct Google Antigravity tool is connected. Collaboration would require an
  accessible Antigravity workspace on the same repository and a separate branch,
  or exported changes to review. No Antigravity work is claimed.

## Existing implementation

| Area | Observed state | Evidence / limitation |
| --- | --- | --- |
| FastAPI foundation | Implemented and baseline tests pass | App factory, settings, CORS, health/readiness, DB session lifecycle |
| Authentication | Backend implemented; isolated tests pass | Argon2id, HS256 JWT with issuer/audience/time claims, active user lookup, database roles |
| Classrooms | Backend implemented; isolated tests pass | Ownership, joining by code, memberships, roster, removal and leave |
| Assignments/programs | Backend implemented; isolated tests pass | Draft CRUD, ordered programs, publication validation, enrolled-student visibility |
| Hidden tests | Filtering implemented; naming contract broken for requested `hidden` input | API and DB accept `private`; student serializer selects only `public` |
| Frontend UI | Preview implementation | React/Vite/Tailwind, responsive layout, accessible labels, Monaco bundled locally |
| Frontend authentication | Missing integration | AuthForm validates locally; no fetch, token store, auth provider or protected routes |
| Frontend classroom/program workflows | Preview only | Imported sample data and validation-only forms |
| Attendance | Preview only | In-memory reducer and demo code; no tables or APIs |
| Progress/integrity | Preview only | Sample scores, attendance and review activity; no real submissions |
| Code execution/grading | Missing | Run/Submit disabled, no sandbox, queue, worker, submission or evaluation models |
| Drafts/history | Missing persistence | Per-language in-memory drafts disappear on navigation/refresh |
| Admin | Missing | User role constraint and schemas only allow student/faculty |
| Deployment preparation/CI | Missing | No Dockerfiles, Compose or workflows in repository |

Architecture is appropriate to extend: routes delegate to services; SQLAlchemy models
and Alembic revisions already exist. Preserve the React components and styling.
Do not replace the application or add another backend/frontend framework.

## Priority 1 findings

### Visibility 422 — confirmed cause

`backend/app/schemas/assignment.py:CaseInput.visibility` is a literal of `public`
and `private`. `models/assignment.py` and migration `0004_assignments` enforce the
same values with `ck_test_visibility`. Thus `hidden` fails request validation before
any insertion. This is a terminology/API contract mismatch, not a failed JWT.

Recommended minimal compatible fix: accept `hidden` at the API boundary and normalize
it to the existing stored value `private`. Keep accepting `private` for existing
clients, preserve existing rows and migrations, and document canonical responses.
Filtering must continue to select only `public` for students. Never change hidden
cases to public to satisfy validation. Previously created public cases cannot safely
be identified and reclassified automatically; faculty must review those records.

### Student 401 — original request not yet reproducible

Assignment list/details depend on `Authenticated`, not `Faculty`. Wrong-role writes
return 403; inaccessible classroom or draft reads return 404. A 401 originates in
authentication: missing/non-Bearer credentials, invalid/expired JWT, unknown user or
inactive user. Default token lifetime is 30 minutes.

The original assignment fixture creates tokens directly. Add a regression that logs
in through `/auth/login`, uses that returned token on `/auth/me`, joins the classroom,
and retrieves published assignments. Check missing, malformed, duplicated Bearer and
expired credentials without weakening authorization.

The frontend currently makes no requests, so it cannot itself produce the reported
backend 401. A missing/expired/copied token in Swagger or another API client is a
plausible explanation, not an established root cause. The failing request headers
(token redacted), response and local server state are not in this repository.
No authentication bypass or student-to-faculty permission change is justified.

## Security review

Existing strengths: explicit allowed CORS origins; required generated signing secret;
password hashing; current database role checks; ownership/membership scoping; strict
input DTOs; redacted validation inputs; non-cacheable private responses; parameterized
ORM queries; positive marks and uniqueness constraints; reference solutions excluded
from student DTOs. No confirmed hidden-data leak was found in inspected read paths.

Gaps and risks to address before completion:

1. No authentication/enrollment rate limiting. Expensive password verification can
   be abused; registration also needs bounded request/resource handling.
2. No refresh, revocation/logout backend, password reset, email verification or admin
   provisioning. UI text promises features not implemented. Faculty self-registration
   is disabled by default and prohibited in production, which should be preserved.
3. Preview role switches are not authorization. Replace them with server identity when
   integrating; protect UI routes while continuing server-side checks.
4. Hidden cases changed to public during manual testing are now student-visible.
   The server cannot infer which public cases were intended to be hidden.
5. No execution isolation exists yet; never add direct execution in the API process.
   A worker will need container resource limits, no network, no secrets/host mounts,
   bounded output, cleanup, deadlines and queue/backpressure controls.
6. Program collections permit large aggregate request/response sizes. Per-field
   limits alone do not bound an assignment list containing many large test cases.
7. Existing tests do not prove PostgreSQL locking, migrations under real data, or
   concurrent publication/edit behavior. Add live PostgreSQL integration checks.
8. Python dependencies use broad ranges and have no lock. Record resolved versions
   for reproducible testing; vulnerability-free status is not established by this audit.

## Architectural and UX findings

- Reads serialize programs and tests with repeated queries (N+1); bulk loading is
  appropriate when implementing real dashboards, after correctness is established.
- Aggregate program replacement deletes/recreates test cases. Freeze grading inputs
  for each submission so future edits cannot alter historical results.
- Refresh currently loses drafts. Persist drafts keyed by user/program/language,
  including local recovery and a debounced server save with visible errors.
- UI registration requires 8 characters plus complexity, while the API requires
  12–128 characters. Align validation during integration.
- UI discusses invitations and attendance codes; backend uses classroom join codes
  and has no attendance workflow. Use the current handoff's session workflow.
- Admin role, academic setup, analytics and CSV export need actual models/APIs and
  access checks; preview calculations are not sufficient.
- Existing frontend checks assert preview behavior. Replace/add workflow tests as
  screens are integrated, rather than keeping tests that only validate placeholders.

## Implementation order and gates

1. Fix visibility contract, test student privacy, test real login-to-assignment flow;
   diagnose the user's original 401 with redacted local evidence if not reproduced.
2. Add a shared API client/auth provider, token expiry behavior and protected routes;
   integrate existing login, classrooms, weekly programs and assignment forms.
3. Add sessions and attendance; then isolated Docker worker/execution and a separate
   grading service. Test C/C++/Java/Python, errors, timeouts and hidden-output privacy.
4. Add persistent drafts, attempts/history, progress, faculty analytics/export and
   admin/academic functions based on real stored data.
5. Verify PostgreSQL migrations, security boundaries, browser end-to-end flow,
   resource failures, build/lint/tests and local operating documentation.

Per the handoff, Priority 2 must not start until the two Priority 1 issues are
resolved. Do not label an unreproduced historical 401 as fixed. Deployment remains
prohibited until the user's exact explicit deployment approval.
