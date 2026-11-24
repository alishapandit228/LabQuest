# Local setup

## Windows with Docker Desktop

Prerequisites: Git, Docker Desktop with Linux containers/WSL2, and PowerShell. Docker must enforce cgroup v2 CPU, memory and PID limits. Application startup requires no host Python or Node installation.

From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/configure.ps1
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose exec api python -m app.bootstrap
docker compose exec worker python -m app.check_runtime
Start-Process http://localhost:8080
```

Keep `.env` private. It contains independently generated database administrator, migration, application and signing secrets. `COOKIE_SECURE=false` is only for local HTTP; use true with HTTPS. Always use the same hostname as `PUBLIC_ORIGIN`, including for login and invitations. Do not replace localhost with another hostname without updating the configuration.

Bootstrap refuses to create another administrator once one exists. Sign in as the administrator and create a faculty account; public registration always creates students. There are no default application passwords or sample grades.

For Linux, copy `.env.example` to `.env`, generate independent random URL-safe secrets, set `DOCKER_GID` to `stat -c %g /var/run/docker.sock`, then use the same Compose commands. Rootless Docker requires cgroup delegation and an appropriate socket path. Do not grant Docker access to the API.

## First real workflow

1. Administrator creates faculty credentials. Faculty signs in and creates a classroom.
2. Student registers and joins using the classroom join code, or accepts an email-bound invitation after signing in with the matching address.
3. Faculty adds a weekly assignment, questions, allowed languages, reference solutions and public/private weighted tests, then publishes. A program's test marks must match its total marks to publish.
4. Faculty activates a timed lab session. Carry-forward permits expired assignments during that active session; otherwise assignment deadlines apply.
5. Student enters the active session. The backend verifies enrollment and session timing and records attendance once. No attendance code is used.
6. Student edits Monaco code, chooses a language, enters run input, explains the solution and submits. Only a healthy resource-enforcing worker enables the controls. Draft editing and autosave remain available when execution is unavailable.
7. Results and progress reflect persisted attempts. Faculty can inspect results, attendance, manual integrity evidence and export a CSV report.

Passwords/tokens are never saved to browser storage. Code drafts are deliberately stored locally and on the server; local app drafts clear on logout or session expiry. Snapshots and paste-size metadata are disclosed in the workspace. They are review aids, not proof of originality.

## Verification commands

```powershell
docker compose --profile tests run --rm --build backend-tests
docker compose run --rm migrate python -m alembic current
docker compose run --rm migrate python -m alembic check
docker compose exec worker python -m app.check_runtime
```

The first command runs unit/API tests, with live sandbox and opt-in PostgreSQL migration tests skipped. To run sandbox tests with an installed Python 3.12 and Node 24 toolchain:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
$env:LABQUEST_SANDBOX_TESTS='1'
$env:LABQUEST_REQUIRE_SANDBOX='1'
.\.venv\Scripts\python -m pytest tests/test_sandbox_live.py -q
cd ..\frontend
npm ci
npm run lint
npm run build
npm audit
npx playwright install chromium
cd ..
python scripts/run_e2e.py
```

The E2E runner creates a separate `labquest-e2e` Compose project, `.env.e2e` and `labquest_e2e` database on port 58080. It never resets existing volumes. After browser checks, it also dumps the disposable database and restores it into a uniquely named temporary database, comparing core row counts and the Alembic revision before removing only that temporary database and dump. It never restores over the source. Its test-only administrator is restricted to a database ending `_e2e`; do not point it at production. It intentionally fails full acceptance if resource limits are unsupported. `--verify-fail-closed` verifies only the safe execution-unavailable branch and does not bypass isolation. SMTP delivery is not exercised by this test.

Set `LABQUEST_MIGRATION_URL` to a disposable PostgreSQL connection URL to enable `pytest tests/test_migrations_postgres.py`. This test uses a random schema inside a rolled-back transaction and checks preservation of an existing user through upgrade/downgrade/upgrade. Never run destructive historical downgrade commands against live data.

## Native development

Use Python 3.12, Node 24 and PostgreSQL 18. Install backend requirements-dev and frontend dependencies. Copy backend/.env.example to backend/.env and configure a private local database and generated JWT secret. Apply `python -m alembic upgrade head` from backend before running `uvicorn app.main:app --reload`. Run `npm run dev -- --host 0.0.0.0` from frontend. Vite forwards `/api` to localhost:8000. Run `python -m app.worker` separately with access to the built sandbox image and enforcing Docker daemon.

The cloud workspace's localhost is not your Windows localhost. Use a platform-provided forwarding URL if available; otherwise run this stack locally. No public preview is deployed automatically.

## Troubleshooting

- `Execution unavailable`: inspect worker health and run `app.check_runtime`. Enable delegated cgroups on the host or move to a capable host; do not remove guards.
- Worker socket permission denied: configure the correct socket group/path and recreate the worker. Never mount the socket into API/frontend/sandboxes.
- Login refresh fails: match PUBLIC_ORIGIN and browser URL, enable cookies, check HTTPS/COOKIE_SECURE, and keep clocks synchronized.
- No password-reset email: configure STARTTLS SMTP_HOST/PORT/USER/PASSWORD/SENDER and verify delivery separately. The recovery endpoint deliberately gives the same response for unknown accounts and unavailable delivery.
- Existing database missing new roles: PostgreSQL initialization runs only on a fresh volume. Follow the existing-data upgrade section in DEPLOYMENT.md; preserve the volume.
- Logs: `docker compose logs --tail 100 api worker migrate`. Do not share environment files, database URLs, reset links or invitation links.
