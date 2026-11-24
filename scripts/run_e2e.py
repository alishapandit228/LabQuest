"""Run against a dedicated *_e2e database; never resets existing data or volumes."""

import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
import urllib.request

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--env-file", default=str(root / ".env.e2e"))
parser.add_argument("--project", default="labquest-e2e")
parser.add_argument("--docker-host")
parser.add_argument("--compose-override")
parser.add_argument("--no-build", action="store_true")
parser.add_argument(
    "--verify-fail-closed",
    action="store_true",
    help="Verify the execution-unavailable path; does NOT bypass sandbox protection",
)
args = parser.parse_args()
if not args.project.startswith("labquest-e2e"):
    raise SystemExit("Test project names must start with labquest-e2e")
path = Path(args.env_file)
if not path.exists():
    values = {
        key: secrets.token_urlsafe(48)
        for key in [
            "POSTGRES_PASSWORD",
            "MIGRATION_DB_PASSWORD",
            "APP_DB_PASSWORD",
            "JWT_SECRET",
            "E2E_ADMIN_PASSWORD",
        ]
    }
    values.update(
        POSTGRES_DB="labquest_e2e",
        PUBLIC_ORIGIN="http://localhost:58080",
        WEB_PORT="58080",
        COOKIE_SECURE="false",
        APP_ENV="production",
        E2E_ADMIN_EMAIL="e2e-admin@example.edu",
    )
    path.write_text("".join(f"{key}={value}\n" for key, value in values.items()))
    path.chmod(0o600)
values = dict(
    line.split("=", 1)
    for line in path.read_text().splitlines()
    if line and not line.startswith("#") and "=" in line
)
if not values.get("POSTGRES_DB", "").endswith("_e2e"):
    raise SystemExit("Refusing tests against a database not ending in _e2e")
env = os.environ.copy()
if args.docker_host:
    env.pop("DOCKER_HOST", None)
    env.pop("DOCKER_CONTEXT", None)
docker = ["docker"] + (["--host", args.docker_host] if args.docker_host else [])
# Match the Linux socket group in the trusted worker without running it as root.
socket_path = (
    args.docker_host or env.get("DOCKER_HOST", "unix:///var/run/docker.sock")
).removeprefix("unix://")
if (
    os.name != "nt"
    and socket_path.startswith("/")
    and "DOCKER_GID" not in values
    and "DOCKER_GID" not in env
):
    try:
        metadata = json.loads(
            subprocess.check_output(
                docker + ["info", "--format", "{{json .}}"], env=env
            )
        )
        rootless = any(
            "rootless" in option for option in metadata.get("SecurityOptions", [])
        )
        env["DOCKER_GID"] = "0" if rootless else str(os.stat(socket_path).st_gid)
        env.setdefault("DOCKER_SOCKET", socket_path)
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
compose = docker + [
    "compose",
    "--env-file",
    str(path),
    "-p",
    args.project,
    "-f",
    str(root / "compose.yaml"),
]
if args.compose_override:
    compose += ["-f", args.compose_override]


def run(command, **kwargs):
    subprocess.run(command, cwd=root, env=env, check=True, **kwargs)


run(compose + ["config", "--quiet"])
if not args.no_build:
    run(compose + ["build"])
run(compose + ["up", "-d", "--no-build"])
base = values["PUBLIC_ORIGIN"]
for attempt in range(120):
    try:
        with urllib.request.urlopen(base + "/api/v1/health", timeout=2) as response:
            if response.status == 200:
                break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit("Test application did not become healthy")
info = json.loads(
    subprocess.check_output(docker + ["info", "--format", "{{json .}}"], env=env)
)
supported = (
    all(info.get(key) is True for key in ["MemoryLimit", "CpuCfsQuota", "PidsLimit"])
    and info.get("OSType") == "linux"
)
if not supported and not args.verify_fail_closed:
    raise SystemExit(
        "Enforceable Docker CPU/memory/PID limits unavailable. Grading acceptance cannot run. --verify-fail-closed tests only the safe unavailable path."
    )
env.update(
    E2E_BOOTSTRAP="1",
    E2E_ADMIN_EMAIL=values["E2E_ADMIN_EMAIL"],
    E2E_ADMIN_PASSWORD=values["E2E_ADMIN_PASSWORD"],
    LABQUEST_BASE_URL=base,
    E2E_EXECUTION_SUPPORTED="1" if supported else "0",
)
run(
    compose
    + [
        "exec",
        "-T",
        "-e",
        "E2E_BOOTSTRAP",
        "-e",
        "E2E_ADMIN_EMAIL",
        "-e",
        "E2E_ADMIN_PASSWORD",
        "api",
        "python",
    ],
    input=(root / "scripts/seed_e2e.py").read_bytes(),
)
subprocess.run(
    ["npm.cmd" if os.name == "nt" else "npm", "run", "test:e2e"],
    cwd=root / "frontend",
    env=env,
    check=True,
)
# Verify a logical backup on this disposable test database only. Never restore
# over the source database or another installation's data.
backup_id = secrets.token_hex(8)
restore_database = "labquest_restore_" + backup_id
backup_file = "/tmp/labquest-e2e-" + backup_id + ".dump"
snapshot_query = (
    "SELECT json_build_array("
    + ",".join(
        f"(SELECT count(*) FROM {table})"
        for table in [
            "users",
            "classrooms",
            "assignments",
            "programs",
            "submissions",
            "attendance",
        ]
    )
    + ",(SELECT version_num FROM alembic_version))"
)


def database_command(*command):
    return (
        subprocess.check_output(
            compose + ["exec", "-T", "db", *command], cwd=root, env=env
        )
        .decode()
        .strip()
    )


restore_created = False
try:
    database_command(
        "pg_dump",
        "-U",
        "postgres",
        "-d",
        values["POSTGRES_DB"],
        "-Fc",
        "-f",
        backup_file,
    )
    expected = database_command(
        "psql", "-U", "postgres", "-d", values["POSTGRES_DB"], "-Atqc", snapshot_query
    )
    database_command("createdb", "-U", "postgres", restore_database)
    restore_created = True
    database_command(
        "pg_restore",
        "-U",
        "postgres",
        "-d",
        restore_database,
        "--no-owner",
        "--no-privileges",
        "--exit-on-error",
        backup_file,
    )
    restored = database_command(
        "psql", "-U", "postgres", "-d", restore_database, "-Atqc", snapshot_query
    )
    if restored != expected:
        raise SystemExit("Backup restore verification did not match the test database")
    print(
        "Disposable PostgreSQL backup/restore verified: core row counts and migration revision match."
    )
finally:
    # Both names are generated above; source database/volume is never removed.
    if restore_created:
        database_command("dropdb", "-U", "postgres", restore_database)
    database_command("rm", "-f", backup_file)

print(
    "Grading acceptance verified."
    if supported
    else "Fail-closed portal workflow verified. Resource-enforced execution and real grading acceptance remain unverified here."
)
