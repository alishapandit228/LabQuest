# Continue the existing Windows installation

The website, database and first administrator account are already running on the Windows installation reported in chat. Preserve `.env` and the database volume. Run commands in **PowerShell**, one line at a time; the `PS C:\...>` prompt is not part of any command. Keep Docker Desktop running.

## Update the working website

```powershell
cd "C:\Users\alish\LabQuest"
git pull --ff-only origin main
docker compose up -d --build frontend
```

Wait for startup, then reload http://localhost:8080. Existing accounts and classrooms remain in the database. Do not rerun bootstrap or delete the volume.

An account switch or logout in another tab now clears the stale tab's session and asks it to sign in again. The client also verifies the refreshed profile before retrying a request, so a faculty request is never retried as a different student account. Web Locks coordinate rotating-cookie refreshes where supported. BroadcastChannel messages contain only an event type, with no identity/token/password in browser storage. Use a normal window for one role and Incognito or a separate browser profile for another role when testing simultaneously; all Incognito windows in the same session also share their cookies.

## Finish building the execution image

```powershell
docker compose --progress plain build sandbox-image
```

The compiler download now uses HTTPS, one retry, 30-second connection/data timeouts and a ten-minute overall install deadline. Failed repository downloads stop the build rather than silently using incomplete indexes. TLS certificate verification and Debian package signatures remain enabled. A build failure still needs diagnosis of the Windows Docker network/proxy; the source change is not proof that a particular network is working.

If the command fails, stop and save the final error lines. Do not disable TLS/signature checks, reset Docker, or remove the database volume. If it succeeds:

```powershell
docker compose up -d worker
docker compose exec worker python -m app.check_runtime
docker compose ps -a
```

The worker must have Docker socket access and enforce Linux cgroup v2 CPU, memory and PID limits. If the runtime check fails, leave execution unavailable and resolve the host configuration. Do not remove guards. Refresh the application after the worker is healthy; it publishes a readiness heartbeat.

A successful runtime check is a prerequisite, not the full execution acceptance test. Run the live sandbox and grading E2E tests in SETUP.md before using real student execution. The Codex host cannot provide that acceptance because its resource controls are not enforced.

## SMTP and deployment

In-app notifications work without SMTP. Actual password recovery, invitation emails and email notifications require an operator's SMTP_HOST, SMTP_PORT (STARTTLS), SMTP_USER, SMTP_PASSWORD and SMTP_SENDER in the private `.env`. After configuring them, recreate api/worker with `docker compose up -d api worker` and test delivery to an authorized mailbox. Never paste SMTP secrets into chat or commit them. No credentials were available in this task, so delivery remains unverified.

Before public use, configure HTTPS/DNS and Secure cookies, validate execution on the target host, perform a restore rehearsal with your own protected backups and assess load/security. DEPLOYMENT.md describes the procedure. No public deployment is performed by these commands.
