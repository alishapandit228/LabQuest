from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from uuid import uuid4

import jwt
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, select, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from alembic import command
from alembic.config import Config

from app.api.dependencies import require_role
from app.core.config import Settings
from app.core.security import hash_password, verify_password
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.user import User

PASSWORD = 'Sample-test-password-2026!'


@pytest.fixture
def auth():
    engine = create_engine('sqlite://', poolclass=StaticPool, connect_args={'check_same_thread': False})
    Base.metadata.create_all(engine)  # Private, disposable database; never DATABASE_URL.
    settings = Settings(_env_file=None, allow_faculty_registration=True)
    app = create_app(settings)
    def sessions():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = sessions
    @app.get('/test/student')
    def student(user=Depends(require_role('student'))):
        return {'role': user.role}
    @app.get('/test/faculty')
    def faculty(user=Depends(require_role('faculty'))):
        return {'role': user.role}
    with TestClient(app) as client:
        yield client, settings, engine
    engine.dispose()


def register(client, **patch):
    return client.post('/api/v1/auth/register', json={'full_name': ' Sample Student ', 'email': 'student@example.edu', 'password': PASSWORD, 'role': 'student'} | patch)


def login(client, **patch):
    return client.post('/api/v1/auth/login', json={'email': 'student@example.edu', 'password': PASSWORD} | patch)


@pytest.mark.parametrize('role', ['student'])
def test_register_login_me_roles(auth, role):
    client, settings, engine = auth
    response = register(client, role=role, email='Student@Example.edu')
    assert response.status_code == 201
    user = response.json()
    assert user['email'] == 'student@example.edu' and user['full_name'] == 'Sample Student'
    assert 'password_hash' not in response.text and PASSWORD not in response.text
    with Session(engine) as db:
        stored = db.scalar(select(User))
        assert stored.password_hash.startswith('$argon2id$') and verify_password(PASSWORD, stored.password_hash)
    result = login(client, email='STUDENT@EXAMPLE.EDU')
    assert result.status_code == 200 and result.headers['cache-control'] == 'no-store'
    token = result.json()['access_token']
    claims = jwt.decode(token, settings.jwt_secret.get_secret_value(), algorithms=['HS256'], issuer=settings.jwt_issuer, audience='labquest-client')
    assert claims['sub'] == user['id']
    headers = {'Authorization': f'Bearer {token}'}
    assert client.get('/api/v1/auth/me', headers=headers).json() == user
    other = 'faculty' if role == 'student' else 'student'
    assert client.get(f'/test/{role}', headers=headers).status_code == 200
    assert client.get(f'/test/{other}', headers=headers).status_code == 403
    with Session(engine) as db:
        stored = db.scalar(select(User)); stored.role = other; db.commit()
    assert client.get(f'/test/{role}', headers=headers).status_code == 403
    assert client.get(f'/test/{other}', headers=headers).status_code == 200


def test_duplicates(auth):
    client, _, engine = auth
    assert register(client).status_code == 201
    assert register(client, email='STUDENT@EXAMPLE.EDU').status_code == 409
    with Session(engine) as db:
        db.add(User(full_name='Other', email='STUDENT@EXAMPLE.EDU', password_hash='test-only', role='student'))
        with pytest.raises(IntegrityError): db.commit()
        db.rollback()


@pytest.mark.parametrize('patch', [{'email': 'invalid'}, {'full_name': ' '}, {'full_name': 'a\x00b'}, {'password': 'tinyPASS!'}, {'password': 'a'*129}, {'role': 'admin'}, {'is_active': True}])
def test_invalid_input_redacted(auth, patch):
    response = register(auth[0], **patch)
    assert response.status_code == 422
    assert PASSWORD not in response.text and 'tinyPASS!' not in response.text
    assert 'input' not in response.json()['detail'][0]


def test_password_hashes():
    first, second = hash_password(PASSWORD), hash_password(PASSWORD)
    assert first != second and PASSWORD not in first
    assert verify_password(PASSWORD, first)
    assert not verify_password('wrong', first)
    assert not verify_password(PASSWORD, 'invalid-hash')


def test_login_errors_and_inactive(auth):
    client, _, engine = auth
    register(client)
    wrong, missing = login(client, password='wrong'), login(client, email='missing@example.edu')
    assert wrong.status_code == missing.status_code == 401 and wrong.json() == missing.json()
    token = login(client).json()['access_token']
    with Session(engine) as db:
        user = db.scalar(select(User)); user.is_active = False; db.commit()
    assert login(client).status_code == 401
    assert client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {token}'}).status_code == 401


@pytest.mark.parametrize('header', ['', 'Basic x', 'Bearer broken'])
def test_unauthorized(auth, header):
    response = auth[0].get('/api/v1/auth/me', headers={'Authorization': header})
    assert response.status_code == 401 and response.headers['www-authenticate'] == 'Bearer'


@pytest.mark.parametrize('kind', ['expired', 'key', 'issuer', 'subject', 'missing', 'audience', 'algorithm', 'future', 'deleted'])
def test_invalid_jwt(auth, kind):
    client, settings, _ = auth
    user = register(client).json()
    valid_token=login(client).json()['access_token']
    session_id=jwt.decode(valid_token,settings.jwt_secret.get_secret_value(),algorithms=['HS256'],issuer=settings.jwt_issuer,audience='labquest-client')['sid']
    now = datetime.now(timezone.utc)
    claims = {'sub': user['id'], 'sid':session_id, 'iss': settings.jwt_issuer, 'aud': 'labquest-client', 'iat': now, 'nbf': now, 'exp': now + timedelta(minutes=5)}
    key, algorithm = settings.jwt_secret.get_secret_value(), 'HS256'
    if kind == 'expired': claims['exp'] = now - timedelta(seconds=1)
    if kind == 'key': key = token_urlsafe(48)
    if kind == 'issuer': claims['iss'] = 'other'
    if kind == 'subject': claims['sub'] = 'not-uuid'
    if kind == 'missing': del claims['exp']
    if kind == 'audience': claims['aud'] = 'other'
    if kind == 'algorithm': algorithm = 'HS384'
    if kind == 'future': claims['nbf'] = now + timedelta(hours=1)
    if kind == 'deleted': claims['sub'] = str(uuid4())
    token = jwt.encode(claims, key, algorithm=algorithm)
    assert client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {token}'}).status_code == 401


def test_faculty_gate_and_secrets():
    app = create_app(Settings(_env_file=None))
    app.dependency_overrides[get_db] = lambda: None
    with TestClient(app) as client: assert register(client, role='faculty').status_code == 403
    with pytest.raises(ValidationError): Settings(_env_file=None, app_env='production', allow_faculty_registration=True)
    for secret in ['tinyPASS!', 'CHANGE_ME_'*8]:
        with pytest.raises(ValidationError): Settings(_env_file=None, jwt_secret=secret)


def test_users_migration_roundtrip():
    engine = create_engine('sqlite://')
    with engine.begin() as connection:
        config = Config('alembic.ini'); config.attributes['connection'] = connection
        command.upgrade(config, '0002_users')
        assert 'users' in inspect(connection).get_table_names()
        assert connection.exec_driver_sql('SELECT version_num FROM alembic_version').scalar() == '0002_users'
        command.downgrade(config, '0001_foundation')
        assert 'users' not in inspect(connection).get_table_names()
    engine.dispose()


def test_concurrent_duplicate_is_safe(auth):
    from unittest.mock import Mock
    client, _, _ = auth
    database = Mock()
    database.scalar.return_value = None
    original = Exception('sensitive database details')
    original.sqlstate = '23505'
    database.commit.side_effect = IntegrityError('insert', {}, original)
    client.app.dependency_overrides[get_db] = lambda: database
    result = register(client)
    assert result.status_code == 409
    assert 'sensitive database details' not in result.text
    database.rollback.assert_called_once()


def test_required_secret(monkeypatch):
    monkeypatch.delenv('JWT_SECRET')
    with pytest.raises(ValidationError, match='jwt_secret'):
        Settings(_env_file=None)
