"""Bounded single-process limits. Run one API worker; use an edge limiter when scaling."""

from collections import OrderedDict, deque
from hashlib import sha256
from threading import Lock
from time import monotonic
from fastapi.responses import JSONResponse


def install_rate_limit(app):
    buckets = OrderedDict()
    lock = Lock()

    @app.middleware("http")
    async def sensitive_limit(request, call_next):
        if request.method == "POST" and request.url.path in [
            "/api/v1/auth/login",
            "/api/v1/auth/register",
            "/api/v1/auth/forgot-password",
            "/api/v1/auth/reset-password",
        ]:
            raw = await request.body()
            if len(raw) > 16384:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "Authentication request too large"},
                )
            try:
                payload = await request.json()
                email = (
                    str(payload.get("email", "")).strip().lower()[:254]
                    if isinstance(payload, dict)
                    else ""
                )
            except (ValueError, UnicodeError):
                email = ""
            identity = sha256(email.encode()).hexdigest()
            keys = [((request.client.host if request.client else "unknown", "ip"), 200)]
            if email:
                keys.append(((request.url.path, identity), 20))
            timestamp = monotonic()
            with lock:
                blocked = False
                for key, limit in keys:
                    entries = buckets.pop(key, deque())
                    while entries and entries[0] < timestamp - 60:
                        entries.popleft()
                    if len(entries) >= limit:
                        blocked = True
                    buckets[key] = entries
                if not blocked:
                    for key, _ in keys:
                        buckets[key].append(timestamp)
                while len(buckets) > 10000:
                    buckets.popitem(last=False)
            if blocked:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many attempts. Try again shortly."},
                    headers={"Retry-After": "60"},
                )
        return await call_next(request)
