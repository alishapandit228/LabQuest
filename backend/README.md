# LabQuest backend foundation

Infrastructure only: FastAPI, synchronous SQLAlchemy 2, Psycopg 3, PostgreSQL,
and Alembic. Frontend-backend integration has **not** started. No business models,
authentication, workers, or execution services are implemented.

## Prerequisites and Windows PowerShell setup

Install Python 3.12 and a supported PostgreSQL version. From the repository root:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Edit `.env` locally. Never commit it or put real secrets into `.env.example`.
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
The baseline revision is `0001_foundation`. It contains no business DDL; Alembic
creates its own version table when first run against a database.

For a disposable development database only, `alembic downgrade base` reverses
this empty baseline. Do not reset or downgrade existing shared databases without
review. Future migrations may be destructive and must be reviewed explicitly.

Future models should inherit `app.db.base.Base` and be explicitly imported in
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
