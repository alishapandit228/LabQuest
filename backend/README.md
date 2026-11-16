# LabQuest backend foundation

Backend foundation and authentication: FastAPI, synchronous SQLAlchemy 2, Psycopg 3, PostgreSQL,
and Alembic. Frontend-backend integration has **not** started. Users, classrooms, memberships, weekly assignments, and programs are implemented; no workers or execution services.

## Prerequisites and Windows PowerShell setup

Install Python 3.12 and a supported PostgreSQL version. From the repository root:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Edit `.env` locally and configure the required `JWT_SECRET` using the Step 3.2 instructions below before starting the API or Alembic. Never commit it or put real secrets into `.env.example`.
Dependencies use bounded compatible release ranges; review upgrades before installation.

## PostgreSQL setup

Connect as a PostgreSQL administrator with `psql -U postgres`. Create a dedicated
non-superuser application role and its own database (these commands create new
objects; do not run them over an existing application database):

```sql
CREATE ROLE labquest_user LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password labquest_user
CREATE DATABASE labquest OWNER labquest_user;
\connect labquest
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO labquest_user;
```

`\password` prompts privately; use a strong local password. This development role
owns only the application database and can run its migrations. For production,
use a separate migration owner and grant the runtime role only needed table
permissions once business tables exist. Do not grant superuser or cluster-wide rights.

Set `DATABASE_URL` in `.env`:

```text
postgresql+psycopg://labquest_user:CHANGE_ME@localhost:5432/labquest
```

Replace the placeholder locally. Percent-encode URL-reserved characters in the
password. `DATABASE_URL` is required, validated, and redacted in settings output.
A correctly configured URL does not imply the database is reachable.

`APP_ENV` is `development`, `test`, or `production` (default: development).
`CORS_ORIGINS` defaults to an empty list. Set a JSON array or comma-separated
HTTP(S) origins, for example `["http://localhost:5175","http://localhost:5173"]`.
No wildcards, credentials in URLs, paths, or credentialed CORS are allowed.
Origins must exactly match the browser origin; no trailing slash.

## Start and verify

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- Health: http://localhost:8000/api/v1/health — process liveness; never connects to PostgreSQL.
- Readiness: http://localhost:8000/api/v1/ready — read-only `SELECT 1`; returns 503 with a generic response if SQLAlchemy cannot connect.
- Development docs: http://localhost:8000/docs (disabled with OpenAPI in test/production).

The application factory builds an engine without connecting. Connections have a
short timeout and pool pre-ping; request sessions close with context-manager
cleanup, never implicitly commit, and engine pools are disposed at shutdown.
Startup does not create tables. Unexpected programming errors are not masked as
readiness failures. Production hosting must keep debug tracebacks disabled.

## Tests and migrations

Run commands from `backend/` so `.env` and `alembic.ini` resolve correctly:

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m alembic history
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
```

Normal tests mock database sessions and need no PostgreSQL server. Tests execute
baseline upgrade/downgrade in offline SQL mode; that is not a live PostgreSQL test.
The baseline revision is `0001_foundation`; the authentication revision is `0002_users` and the new head is `0003_classrooms`. The baseline contains no business DDL; Alembic
creates its own version table when first run against a database.

For a disposable development database only, `alembic downgrade base` reverses
the migrations and deletes the users table and all its data. Do not reset or downgrade existing shared databases without
review. Future migrations may be destructive and must be reviewed explicitly.

The users model is imported for autogeneration. Future models should inherit `app.db.base.Base` and be explicitly imported in
`alembic/env.py` before autogeneration. Then use `alembic revision --autogenerate
-m "describe schema change"`, review the generated DDL, and upgrade. No automatic
schema creation runs in the app. Alembic reads the same validated settings and
never embeds credentials in `alembic.ini`.

## Troubleshooting

For readiness 503, check that PostgreSQL is running, host/port and database are
correct, the role can log in, and `pg_hba.conf` permits the connection. Confirm
credentials privately with `psql`; do not share raw connection errors or URLs.
Health 200 with readiness 503 means the process is alive but its database is not
ready. Invalid or missing settings stop startup with validation errors; secret
input values are hidden. Connection timeouts are short, but OS/DNS failures can
still affect response time. No frontend API calls have been added.


## Step 3.2: authentication and roles

New endpoints (JSON requests):

- `POST /api/v1/auth/register`: `full_name`, `email`, `password`, `role`; returns
  safe user fields, HTTP 201. Names must be printable and nonempty; passwords
  are 12–128 characters. Email is validated and normalized to lowercase. A unique
  `lower(email)` database index also prevents case-insensitive duplicates and races.
- `POST /api/v1/auth/login`: `email`, `password`; returns a Bearer access token
  and `expires_in` seconds. Invalid credentials and inactive users receive the
  same generic 401. Missing users still perform a dummy Argon2 verification.
- `GET /api/v1/auth/me`: requires `Authorization: Bearer <access_token>`.

Passwords use salted Argon2id (`argon2-cffi`); JWTs use PyJWT with fixed HS256.
`JWT_SECRET` is required and must contain at least 32 bytes of generated entropy;
length validation rejects short values and placeholders, but cannot measure entropy.
Use a password manager/secret manager for production. Never commit or log secrets.
`JWT_ISSUER` defaults to `labquest-api`; `JWT_EXPIRE_MINUTES` defaults to 30,
allowed range 1–60. Tokens require issuer, audience (`labquest-client`), UUID
subject, expiration, issued-at and not-before claims. Invalid signatures, algorithms,
expired/future tokens and missing claims are rejected. No refresh tokens or token
revocation service are implemented; rotate the signing key to revoke all tokens.

Protected endpoints can use `Depends(get_current_user)` or
`Depends(require_role('faculty'))` / `Depends(require_role('student'))` from
`app.api.dependencies`. Roles and active status are reloaded from PostgreSQL on
**every** authenticated request; client role values never authorize operations.
Authentication failures return 401 with a Bearer challenge; wrong roles return 403.
No extra production role-demo endpoints have been added. Validation responses omit
raw inputs and context to prevent passwords appearing in error JSON. Tokens and
profiles use `Cache-Control: no-store`.

Faculty self-registration defaults to **disabled**. To test locally, use
`APP_ENV=development` and `ALLOW_FACULTY_REGISTRATION=true` (tests use `test`).
Production settings reject faculty self-registration. A controlled faculty
provisioning/approval flow must be implemented before a public rollout. Email
ownership/college-domain verification, faculty approval, rate limiting, abuse
protection, HTTPS deployment and recovery are not implemented here. This is a
production-conscious foundation, not a complete public authentication service.
The API does not claim emails have been verified. Registration reports duplicates
(409) as required; password-reset functionality is intentionally absent, with no
account-existence lookup endpoint. The existing frontend remains an independent UI
preview and does not call these endpoints.

### Windows PowerShell: pull, configure, migrate and test

From your existing LabQuest checkout (preserve any local work before pulling):

```powershell
git pull --ff-only origin main
cd backend
if (!(Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Keep your existing PostgreSQL `DATABASE_URL` in `.env`. Add the new variable names
from `.env.example`. For this PowerShell session, generate a secret without printing
it or placing it in command history:

```powershell
$env:JWT_SECRET = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
$env:APP_ENV = "development"
# Optional, local testing only:
$env:ALLOW_FACULTY_REGISTRATION = "true"
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

The environment variable overrides the placeholder in `.env`. Keep this terminal
open; a new generated key invalidates previous tokens. For a persistent local setup,
store a generated key securely in the ignored `.env` file; never share it in chat.
A fresh `.env.example` is intentionally not runnable until secrets are configured.

Migration `0002_users` adds only `users` and its index/constraints, uses native
PostgreSQL UUID support with Python-generated IDs, and requires no extensions.
It uses PostgreSQL 18-compatible DDL. **Downgrading to `0001_foundation` deletes
all users**, so do not downgrade a real/shared database without a reviewed backup.
The original foundation migration is unchanged. Back up existing databases before
migrating; no startup migration or table creation is performed.

In another terminal, use development Swagger at `/docs` to test JSON registration
and login. Example PowerShell calls (sample credentials only):

```powershell
$body = @{ full_name = "Sample Student"; email = "sample@example.edu"; password = "Local-demo-password-2026!"; role = "student" } | ConvertTo-Json
$user = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/v1/auth/register -ContentType "application/json" -Body $body
$login = @{ email = "sample@example.edu"; password = "Local-demo-password-2026!" } | ConvertTo-Json
$token = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/v1/auth/login -ContentType "application/json" -Body $login
Invoke-RestMethod -Uri http://localhost:8000/api/v1/auth/me -Headers @{ Authorization = "Bearer $($token.access_token)" }
```

Tests use private in-memory SQLite databases for authentication and migration
roundtrips, plus PostgreSQL offline SQL compilation. They never create or drop
objects in `DATABASE_URL`. SQLite success is not a live PostgreSQL 18 test; verify
`alembic upgrade head`, `alembic current`, and the auth API against your local
PostgreSQL 18 instance before deployment.


## Step 3.3: classroom management APIs

All endpoints below require `Authorization: Bearer <access_token>`. The backend
uses the authenticated database identity and current role, never a supplied owner
or student ID for creation or enrollment. No frontend calls or previews changed.
This step implements join-code enrollment as specified for this backend task;
the existing frontend invitation mock workflow remains unintegrated.

| Method | Path under `/api/v1` | Permission / result |
| --- | --- | --- |
| POST | `/classrooms` | Faculty: create, 201; owner assigned by server |
| GET | `/classrooms` | Owned (faculty) or enrolled (student) classes only |
| GET | `/classrooms/{id}` | Owner or member only |
| PATCH | `/classrooms/{id}` | Owner only; name, subject, description |
| DELETE | `/classrooms/{id}` | Owner only, 204; deletes this class and its memberships |
| POST | `/classrooms/join` | Student only, 201; enroll using code |
| POST | `/classrooms/{id}/leave` | Student only, 204; remove own membership |
| GET | `/classrooms/{id}/students` | Owner only; safe student roster |
| DELETE | `/classrooms/{id}/students/{student_id}` | Owner only, 204; membership only, never user account |

List and roster support `limit` (default 50, maximum 100) and `offset` (default 0).
They return JSON arrays, not a pagination envelope. Malformed UUIDs/payloads return
422, missing/invalid authentication 401, and wrong-role actions 403. An inaccessible
class or membership returns 404, including a different faculty owner's class.
Repeated joins return 409; unknown well-formed codes return 404. Empty or malformed
codes return 422. Codes are accepted only by the explicit student join endpoint.

Creation accepts `name` (1–120 printable characters), `subject` (1–160 printable
characters), and optional `description` (up to 5000 characters). Name/subject are
trimmed and cannot be blank. PATCH requires at least one allowed field; null is
allowed only for description. Unknown properties, ownership reassignment and
client-supplied codes are rejected. Clearing description omits that null field
from the response. Responses include id, name, subject, optional description,
owner_id, created_at and updated_at. **Only the owning faculty receives join_code**;
student responses omit the property entirely. Roster objects contain only id,
full_name, email and joined_at, never hashes or authentication fields.

Join codes are 32 uppercase hexadecimal characters generated by the OS-backed
`secrets` module (128 bits). Input is trimmed and uppercased, and the database
has a unique code constraint. Creation retries only that named unique collision,
up to five attempts, then returns a generic 503. Membership uniqueness is also
protected by a database constraint; concurrent duplicate enrollment returns 409.
Joining locks the classroom row on PostgreSQL to coordinate with deletion/joins.
Do not publish join codes in logs or share them with unauthorized students.
These reusable bearer codes are not email-bound invitations and do not expire;
rotation, invitation delivery and enrollment rate limiting are not implemented.

Membership foreign keys cascade only when their classroom or student is deleted.
Deleting a classroom never deletes user accounts. Deleting a faculty owner is
restricted while they own classrooms. Future unrelated relationships should use
restrictive foreign keys by default; no broad ORM delete cascades were added.
Database roles are enforced by API dependencies; SQL foreign keys alone do not
check that a referenced user has the student/faculty role.

### PowerShell examples

Start the API using the Step 3.2 commands. Obtain separate faculty and student
login tokens using `/auth/login` (local faculty registration requires the explicit
development option). Enter tokens locally, without putting them in command history:

```powershell
$facultyToken = Read-Host "Faculty access token" -MaskInput
$studentToken = Read-Host "Student access token" -MaskInput
$facultyHeaders = @{ Authorization = "Bearer $facultyToken" }
$studentHeaders = @{ Authorization = "Bearer $studentToken" }
$body = @{ name = "Programming Lab"; subject = "CS101"; description = "Introductory lab" } | ConvertTo-Json
$room = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/v1/classrooms -Headers $facultyHeaders -ContentType "application/json" -Body $body
# $room contains id, name, subject, description, owner_id, timestamps, and owner-only join_code.
$join = @{ join_code = $room.join_code } | ConvertTo-Json
$enrolled = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/v1/classrooms/join -Headers $studentHeaders -ContentType "application/json" -Body $join
# $enrolled contains the classroom fields but no join_code.
Invoke-RestMethod -Uri http://localhost:8000/api/v1/classrooms -Headers $studentHeaders
Invoke-RestMethod -Uri "http://localhost:8000/api/v1/classrooms/$($room.id)/students" -Headers $facultyHeaders
$patch = @{ name = "Programming Lab A" } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "http://localhost:8000/api/v1/classrooms/$($room.id)" -Headers $facultyHeaders -ContentType "application/json" -Body $patch
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/classrooms/$($room.id)/leave" -Headers $studentHeaders
```

`Read-Host -MaskInput` requires PowerShell 7.1+; in Windows PowerShell 5.1, use
Swagger locally to authorize instead of entering tokens into command history.
Example output shape (placeholders, not real IDs or codes):

```text
Owner:  {id: <uuid>, name: Programming Lab, subject: CS101,
         owner_id: <faculty UUID>, join_code: <32-character generated code>,
         description: Introductory lab, created_at: <timestamp>, updated_at: <timestamp>}
Student: same safe classroom fields, without join_code.
```

### Pull, migrate and test locally

From the existing repository checkout, preserve local work and use your existing
PostgreSQL 18 database URL and JWT secret. No new dependencies or settings are added.

```powershell
git pull --ff-only origin main
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
# Configure DATABASE_URL and JWT_SECRET in the ignored .env, as in Step 3.2.
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Current revision should be `0003_classrooms`. Previously applied migrations remain
unchanged. Downgrading this revision deletes classrooms and memberships; do not run
it on a real database without a reviewed backup. No tests mutate `DATABASE_URL`:
tests use isolated SQLite with foreign keys enabled for membership/cascade tests,
PostgreSQL offline DDL compilation, and a simulated PostgreSQL uniqueness race.
These checks do not establish live PostgreSQL lock/concurrency behavior. Live
PostgreSQL migration/API checks must be performed locally if no server is available
in the cloud environment. No frontend integration, weekly program APIs, attendance,
grading, execution, or email delivery is part of this step.

## Phase 3.4: weekly assignments and programs

### Visibility compatibility and authentication diagnostics (17 November 2026)

Test-case requests accept `public`, `private`, and `hidden`. `hidden` is an alias
normalized to `private` before persistence. Responses retain the canonical values
`public` and `private`. This fixes the reported `hidden` validation 422 without
changing existing rows, migrations, or clients. Students still receive only public
cases and never reference solutions. Faculty can view both kinds. No migration is
needed for this change. Cases temporarily created as public must be reviewed by
their faculty owner; they cannot be automatically identified as intended hidden cases.

Login does not automatically authorize later Swagger requests. Copy only the
`access_token` value from `/api/v1/auth/login` into Swagger's **Authorize** Bearer
field (without adding a second `Bearer` prefix). API clients must send
`Authorization: Bearer <access_token>` on every protected request. Tokens expire
after 30 minutes by default; obtain a fresh token if expired.

The new login-to-assignment regression exercises student and faculty HTTP login,
`/auth/me`, enrollment, publication and private-data filtering. It also checks that
missing, malformed, duplicated-prefix and expired tokens return 401. This does not
prove which condition caused a historical request on a different local server.

For read-only diagnostics against your local API, run from `backend`:

```powershell
.\.venv\Scripts\python.exe scripts/diagnose_student_auth.py
```

Enter student credentials privately at the prompts. The script never prints the
password or JWT, never changes enrollment/assignments, and only connects to loopback.
Share its status-only output if the original 401 remains. Do not share `.env` files,
tokens or passwords. See `docs/TECHNICAL_AUDIT.md` and `docs/PROGRESS.md` at repo root.

Migration head is **`0004_assignments`**, following `0003_classrooms`. No earlier
migration was changed. Tables: `assignments`, `programs`, `reference_solutions`,
`test_cases`. UUIDs, parent indexes, positive week/mark checks, solution language
constraints, and unique per-program reference languages are enforced in the schema.
Assignments have created/updated timestamps; nested edits update the parent timestamp.
Multiple assignments in a week are permitted. Programs have contiguous zero-based
positions, maintained by the API under classroom/assignment locks.

All routes below are under `/api/v1`, require an active JWT-authenticated user,
and use current database roles. Faculty can manage only owned classrooms; students
can read only joined classrooms and published assignments. Inaccessible, draft,
unknown, or mismatched-parent resources return 404. Wrong-role writes return 403;
unauthenticated requests return 401. Hidden content is faculty-only.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/classrooms/{classroom_id}/assignments` | Faculty creates a draft |
| GET | `/classrooms/{classroom_id}/assignments` | Owned/enrolled classroom assignments; students see published only |
| GET | `/assignments/{id}` | Assignment and ordered programs; role-specific safe response |
| PATCH | `/assignments/{id}` | Faculty edits week_number/title/description of a draft |
| DELETE | `/assignments/{id}` | Faculty explicitly deletes assignment and its child programs/solutions/tests |
| POST | `/assignments/{id}/programs` | Faculty appends a program |
| PUT | `/assignments/{id}/programs/{program_id}` | Faculty replaces program content, solution collection and test-case collection |
| DELETE | `/assignments/{id}/programs/{program_id}` | Faculty deletes program and compacts ordering |
| POST | `/assignments/{id}/reorder` | Faculty supplies every existing program ID exactly once |
| POST | `/assignments/{id}/publish` | Faculty validates and publishes |
| POST | `/assignments/{id}/unpublish` | Faculty restores draft status |

Listing uses `limit` (default 50, max 100) and `offset`. At most 100 programs per
assignment and 100 cases per program. Unknown request fields are rejected. Explicit
publish/unpublish actions are required; clients cannot set owner, classroom, position,
or publication status through content bodies. Published content is read-only: edits,
program replacement/deletion and reorder return 409 until the faculty unpublishes.

### Example request bodies

Create a draft:

```json
{"week_number":1,"title":"Week 1: fundamentals","description":"Practice integer addition."}
```

Add a program (or use this complete body with PUT to edit it):

```json
{
  "title":"Sum of integers",
  "problem_statement":"Read two integers and output their sum.",
  "hints":"Use the addition operator.",
  "allowed_languages":["Python"],
  "marks":"10.00",
  "reference_solutions":[{"language":"Python","code":"a, b = map(int, input().split())\nprint(a + b)"}],
  "test_cases":[
    {"input":"2 3","expected_output":"5","visibility":"public","marks":"4.00"},
    {"input":"-3 8","expected_output":"5","visibility":"private","marks":"6.00"}
  ]
}
```

The example values are documentation fixtures, not secrets. Faculty responses
include these private fields; student responses have **no reference_solutions
property** and contain **only public** test cases, including their sample expected
outputs. Private-case inputs, outputs and weights are never selected into student
DTOs. If all cases are private, the student receives an empty test_cases list.
Neither responses nor errors include another classroom's private information.
All successful assignment/content responses use `Cache-Control: no-store`.

Allowed languages are exactly `C`, `C++`, `Java`, `Python`, without duplicates.
Solutions are unique per language and must belong to the program's permitted languages.
Code whitespace and test input/output are preserved. Empty input/output are allowed.
PUT is a **full replacement**, not a partial update: sending empty or omitted
reference_solutions/test_cases removes the corresponding stored collection. Use PUT
to add, edit or remove individual collection entries while including the other entries
you intend to retain. Replacement is transactional and available only in draft state.
Child case/solution IDs are internal; the MVP exposes collections rather than separate
case/solution CRUD routes. No additional dependencies were introduced.

PATCH example: `{"title":"Updated week title","description":"Updated instructions"}`.
Reorder example: `{"program_ids":["<second program UUID>","<first program UUID>"]}`.
Publish/unpublish require no body. Successful creates return 201, deletes return 204,
validation failures return 422, and editing published content returns 409.

### Publication rules and scope

A published assignment must contain at least one program. Every program needs its
question, permitted languages, a nonblank reference solution for **every** permitted
language, and at least one test case. All case weights must be positive decimals
with at most two decimal places. Program marks are optional; when supplied, weights
must sum exactly to that value (decimal arithmetic). When omitted, positive test
weights define the available grading allocation without storing an aggregate score.
Drafts may omit solutions/tests or have mismatched totals until publication validation.
No code is compiled, run, or checked for correctness; publication validates structure,
not solution correctness. No execution, grading, submissions, attendance, email,
WebSockets, or frontend integration is implemented.

Assignment deletion cascades only through its owned program/solution/test data.
A classroom with assignments now returns **409** on classroom deletion; the faculty
must explicitly delete its assignments first. This preserves course content instead
of silently cascading new data. Existing empty-classroom deletion still works.
Downgrading `0004_assignments` removes these four tables and their data; never downgrade
shared/real databases without a reviewed backup. Users/classrooms/memberships remain.

### Local verification (PowerShell)

From the repository checkout, retain the existing ignored `.env` with DATABASE_URL
and JWT_SECRET. No new environment settings are required:

```powershell
git pull --ff-only origin main
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Confirm revision `0004_assignments`. Use `/docs` in development to authorize a faculty
JWT, create a classroom and draft, append a program using the body above, publish, then
use an enrolled student's token to inspect the published response. Verify no private
cases or solutions appear, and that draft/other-classroom access returns 404. See the
prior classroom section for creating/enrolling test accounts. Avoid using real student
data for local verification. Tests use isolated SQLite databases plus offline PostgreSQL
migration compilation; these do not replace live PostgreSQL concurrency/migration checks.
