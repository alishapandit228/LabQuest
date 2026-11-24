# Security model and limits

## Authentication and authorization

Argon2 hashes protect passwords. Short-lived HS256 JWTs validate issuer, audience, timing, user UUID and database-backed session UUID. Access tokens remain in JavaScript memory. Rotating 14-day opaque refresh credentials are stored as SHA256 hashes on the server and delivered through HttpOnly, SameSite=Strict cookies. Refresh/logout reject a supplied non-allowlisted Origin and require a double-submit CSRF token. Production requires Secure cookies over HTTPS. Refresh replay revokes the entire family; logout, deactivation and password reset revoke sessions. Older pre-session JWTs require a fresh login after this upgrade.

Public faculty registration is forbidden regardless of frontend state. Only admins provision faculty. Faculty ownership, student enrollment, active account and session checks run on the backend. Admins cannot silently impersonate students. College email domain ownership/verification is not enforced in this MVP; configure an institutional registration policy before broad adoption.

Reset tokens are random, hashed, expiring and single-use. Responses do not disclose account existence. SMTP credentials are operator-supplied; real email delivery is not implied by successful API responses. Email-bound classroom invitations expire in 48 hours and are single-use. Reusable classroom join codes remain supported; faculty should share them privately.

Sensitive endpoints have bounded per-process account/IP throttles and request limits. The default deployment runs one API process. Multiple replicas require a shared edge rate limiter; this MVP deliberately avoids a new Redis dependency. SQLAlchemy parameterization, typed bounds, generic database errors and redacted validation responses reduce injection and accidental secret exposure. Nginx does not log query strings containing invitation/reset tokens.

## Execution boundary

The API queues database jobs; it never executes source code. A separate trusted worker uses Docker. Each compiler/run container has:

- Non-root UID/GID 1000, no capabilities, no-new-privileges, read-only root.
- No network, Docker socket, application environment/secrets, database credentials or host bind mounts.
- 512 MiB memory with no extra swap, one CPU, 64 PID limit, 32 MiB writable tmpfs.
- CPU limit 3 seconds soft / 4 seconds hard per child; execution wall timeout 4 seconds, compilation 15 seconds; outer sandbox deadline 25 seconds and overall evaluation deadline 120 seconds.
- Bounded 64 KiB output/file size, bounded file descriptors and worker transport output; process-group cleanup and forced container removal.

Docker capability reporting and actual cgroup v2 limits inside the sandbox are both checked. Unsupported or unenforced controls produce an infrastructure error with **no grade**. A missing/old heartbeat disables frontend execution. Direct API requests cannot bypass sandbox enforcement. Live tests cover all four languages, infinite loops, oversized output, compilation failure, memory pressure and network/filesystem restrictions.

**Docker is a shared-kernel isolation layer, not a complete hostile-code security boundary.** The trusted worker's daemon socket grants host-level power if that worker is compromised. Keep the host dedicated, patched, without unrelated secrets/workloads; restrict administrators and never expose the daemon over TCP. For untrusted public use, move execution to a dedicated runner host or stronger isolation and commission a security review. Do not expose this single-host MVP broadly on the strength of unit tests alone.

## Evaluation/data policy

Jobs freeze test inputs/outputs/weights and integrity context at enqueue time. Grading uses those immutable cases, not a later edit. Comparison normalizes CRLF, trims trailing whitespace per line and trims trailing output whitespace; it is otherwise case-sensitive. Each passing test earns its configured weight. The best completed submit contributes progress. Runs do not award marks. Infrastructure failures do not become zero-mark grades.

Student serializers never include reference solutions, private input, private expected output, private actual output or private runtime stderr. Private cases expose only status/pass/weight metadata. Compilation diagnostics may reflect the student's own source. Faculty can review only their classrooms. CSV exports neutralize formula-leading names.

Drafts/source and bounded code snapshots are sensitive academic records stored in PostgreSQL, with local drafts also on the student's device. Large-paste metadata records sizes/timing, not a second clipboard text copy. Client evidence is forgeable; manual review never automatically penalizes or claims plagiarism. There is no keylogging, screen capture, tab monitoring or AI originality scoring. Establish institutional consent, retention and deletion procedures before adoption.

## Operations

PostgreSQL is private, with a migration owner and a separate non-owner DML application role. The API cannot change schema or read/write alembic_version. Credentials and volumes must remain private. Keep encrypted, access-controlled backups and verify restores. No secrets/default admin passwords are committed. Containers download dependencies from public registries at build time; dependency audits are automated but are not a penetration test.

No public deployment was performed. TLS, DNS, SMTP delivery, production restore rehearsals, load capacity, Windows execution acceptance and external security review remain operator acceptance tasks.
