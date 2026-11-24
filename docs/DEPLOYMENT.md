# Single VPS deployment and operations

This is a guide, not a record of a public deployment. No infrastructure has been purchased or provisioned. Use a supported Linux host with Docker Engine/Compose and enforced cgroup v2 CPU, memory and PID limits. Size for compiler concurrency; start with one worker and measure resource usage. Keep unrelated secrets/workloads off an execution host.

## New installation

1. Restrict SSH to authorized operators. Patch the host and Docker. Disable public Docker daemon access. Use firewall rules that expose only SSH and the HTTPS reverse proxy; PostgreSQL has no published port.
2. Clone the private repository using a read-only deployment credential. Copy `.env.example` to `.env`, restrict permissions, and generate independent random URL-safe database administrator, migration, application and JWT secrets. Never use example placeholders.
3. Set PUBLIC_ORIGIN to the exact HTTPS origin, COOKIE_SECURE=true and the correct DOCKER_GID/socket. Keep BIND_ADDRESS=127.0.0.1. Configure optional SMTP STARTTLS credentials privately.
4. Run `docker compose config --quiet`, `docker compose up -d --build`, `docker compose exec api python -m app.bootstrap` and `docker compose exec worker python -m app.check_runtime`.
5. Install an operator-managed HTTPS reverse proxy on the host that forwards the application to 127.0.0.1:8080, including `/api`. Obtain and renew a certificate. The supplied Nginx is the internal same-origin frontend/API proxy; it does not terminate public TLS. Set request size/time limits at the public edge too. Keep CORS explicit.
6. Run the live sandbox suite and full grading E2E on a dedicated test database, then test real SMTP password recovery, invitation delivery and notifications with an authorized recipient. Validate domain/cookies/redirects, private case redaction, backups and restores before student use.

A healthy web page or successful `app.check_runtime` alone is insufficient acceptance: the live suite checks actual in-container resource limits and behavior. There is no insecure fallback. The Codex environment used to implement this change lacks those limits.

## Upgrading existing installations

Back up first. Preserve all earlier Alembic revisions and database data. Read schema changes and arrange a maintenance window. Stop API/worker while changing credentials/ownership. The new head is `0008_integrity_context`, after existing `0004_assignments`; upgrades add operational tables, admin roles, assignment deadlines/program metadata, frozen grading cases, invitations/delivery state and integrity context.

For an installation already using the supplied owner/application role separation:

```sh
git pull --ff-only
docker compose build
docker compose stop api worker
docker compose run --rm migrate
docker compose up -d
docker compose run --rm migrate python -m alembic current
docker compose run --rm migrate python -m alembic check
docker compose exec worker python -m app.check_runtime
```

New PostgreSQL initialization creates the roles only on a fresh volume. An existing database from the older native setup requires an operator-reviewed role transition: create non-superuser/non-createdb/non-createrole `labquest_owner` and `labquest_app` roles with independent secrets; transfer application schema/table/sequence ownership to the owner; grant application CONNECT, schema USAGE, table SELECT/INSERT/UPDATE/DELETE and sequence usage, with equivalent owner default privileges. Revoke public schema CREATE and application access to alembic_version. Set migration DATABASE_URL to owner and API/worker DATABASE_URL to app. Verify actual permissions before restart. Do not reuse a superuser URL for running the API, and do not delete a volume to trigger initialization.

The default Compose database is PostgreSQL 18. Do not attach an older major-version volume directly; use PostgreSQL's supported major upgrade or a tested logical backup/restore into a new volume, retaining the original until verification. Existing users must log in again because access tokens now require a database session ID. The app does not reset passwords during upgrade.

Downgrade is not a normal upgrade recovery strategy: later tables contain submissions and sessions. Restore a verified pre-upgrade backup when needed under an explicit recovery plan. The migration refuses to downgrade the role constraint while admin users remain.

## Backups

Create a protected backups directory, then use an operator shell. A sample Windows logical backup command writes from inside the database container to avoid PowerShell binary redirection problems:

```powershell
docker compose exec -T db sh -c 'pg_dump -U postgres -d "$POSTGRES_DB" -Fc -f /tmp/labquest.dump'
docker compose cp db:/tmp/labquest.dump ./backups/labquest.dump
docker compose exec -T db rm /tmp/labquest.dump
```

Encrypt and copy backups off-host, restrict access and define retention. They contain academic source, scores and personal information. Perform restores into a separate private database and verify migrations/application data before considering backups reliable. Restore procedure and disaster recovery must be rehearsed by the operator; the disposable E2E database has an automated dump/restore check, but no production recovery rehearsal was performed here.

## Monitoring

- `docker compose ps` and `docker compose logs --tail 100 api worker migrate`.
- `/api/v1/health` is process liveness; `/api/v1/ready` checks database access.
- Admin dashboard exposes worker heartbeat/execution readiness and SMTP configuration, not credentials.
- The worker polls PostgreSQL with SKIP LOCKED, records queue/error states and recovers stale running jobs after ten minutes. There is no Redis requirement. Deadline/in-app notices are deduplicated; configured SMTP notification delivery retries up to three times without breaking core operations.
- Monitor disk growth, job backlog, database connections, memory/CPU pressure, SMTP errors and Docker cleanup. Define retention for drafts, attempts, snapshots, notifications and audit records; automated institutional retention policy is not included.

CI performs automated checks on push/PR; it does not deploy. Before public use, validate all checks on the target host, TLS/DNS, SMTP, load limits and the security considerations in SECURITY.md.
