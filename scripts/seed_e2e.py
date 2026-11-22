"""Test bootstrap only. Feed to `docker compose exec -T api python` via stdin."""
import os
from sqlalchemy import select
from app.core.config import get_settings
from app.db.session import build_engine,build_session_factory
from app.models import User
from app.core.security import hash_password,verify_password
from sqlalchemy.engine import make_url
settings=get_settings()
if os.getenv('E2E_BOOTSTRAP')!='1' or not make_url(settings.database_url.get_secret_value()).database.endswith('_e2e'):
    raise SystemExit('Refusing test bootstrap outside an explicitly opted-in *_e2e database')
email=os.environ['E2E_ADMIN_EMAIL'];password=os.environ['E2E_ADMIN_PASSWORD']
engine=build_engine(settings)
with build_session_factory(engine)() as db:
    existing=db.scalar(select(User).where(User.email==email))
    if existing:
        if existing.role!='admin' or not verify_password(password,existing.password_hash):raise SystemExit('Existing test bootstrap account differs; no data changed')
    else:
        if db.scalar(select(User.id).where(User.role=='admin')):raise SystemExit('Another admin exists; refusing bootstrap')
        db.add(User(full_name='E2E Administrator',email=email,password_hash=hash_password(password),role='admin'));db.commit()
engine.dispose()
print('Disposable E2E administrator ready.')
