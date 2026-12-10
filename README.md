## LabQuest

LabQuest is a college programming lab platform built with React, Vite, Tailwind CSS, Monaco, FastAPI, SQLAlchemy and PostgreSQL. Students join classrooms, work on published assignments, attend active lab sessions and track results. Faculty manage questions, private tests, sessions and manual integrity reviews. Administrators provision faculty and manage accounts.

The live application uses backend data and permissions. Historical preview components remain in the source for reference but are not mounted by the application router.

**Acceptance status:** portal integration, database migrations and fail-closed execution behavior have been tested. This Codex host does not enforce Docker CPU/memory/PID limits, so secure live execution and end-to-end grading acceptance remain blocked here. Run the enforced sandbox and grading tests on a capable Linux Docker host before using student execution. SMTP delivery also requires operator configuration and verification. See [test report](docs/TEST_REPORT.md).

## Windows quick start

Install Git and Docker Desktop, enable its WSL2 Linux container engine, then run PowerShell from the repository root:

```powershell
git clone https://github.com/alishapandit228/LabQuest.git
cd LabQuest
powershell -ExecutionPolicy Bypass -File scripts/configure.ps1
docker compose config --quiet
docker compose up -d --build
docker compose exec api python -m app.bootstrap
docker compose exec worker python -m app.check_runtime
Start-Process http://localhost:8080
```

The bootstrap command prompts for the first administrator's details and password. Create faculty accounts from the administrator dashboard; students self-register. The configuration script refuses to overwrite an existing `.env`. The runtime check must succeed before enabling code execution; a healthy portal alone does not prove sandbox security.

Docker Compose applies migrations before starting the API and worker. Existing data lives in a named PostgreSQL volume. Do not use `down -v` to upgrade or troubleshoot an existing installation.

- [Continue the existing Windows installation](docs/REMAINING_SETUP.md)
- [Local setup and verification](docs/SETUP.md)
- [VPS deployment, upgrades and backups](docs/DEPLOYMENT.md)
- [API endpoints and examples](docs/API.md)
- [Security model and execution limits](docs/SECURITY.md)
- [Test report and completion checklist](docs/TEST_REPORT.md)

No public deployment or paid service is required by this repository. GitHub Actions runs backend, frontend, migration, security and Docker execution checks.
