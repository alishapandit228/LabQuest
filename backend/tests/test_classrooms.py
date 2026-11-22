from unittest.mock import Mock, patch
from uuid import uuid4
from datetime import timedelta
from app.services.sessions import now,digest
from app.models.mvp import RefreshSession

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect, select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models import User, Classroom, ClassroomMembership
from app.services import classrooms as service


@pytest.fixture
def classroom_api():
    engine = create_engine('sqlite://', poolclass=StaticPool, connect_args={'check_same_thread': False})
    @event.listens_for(engine, 'connect')
    def foreign_keys(connection, record):
        connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    settings = Settings(_env_file=None)
    app = create_app(settings)
    def sessions():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = sessions
    identities = {}
    with Session(engine) as db:
        for name, role in [('owner', 'faculty'), ('other', 'faculty'), ('student', 'student'), ('stranger', 'student')]:
            user = User(id=uuid4(), full_name=name, email=f'{name}@example.edu', password_hash='not-used-for-fixture-login', role=role)
            db.add(user)
            db.flush()
            session=RefreshSession(id=uuid4(),user_id=user.id,family_id=uuid4(),token_hash=digest(str(uuid4())),expires_at=now()+timedelta(days=14),revoked=False)
            db.add(session)
            identities[name] = {'id': user.id, 'headers': {'Authorization': f'Bearer {create_access_token(user.id, settings,session.id)}'}}
        db.commit()
    with TestClient(app) as client:
        yield client, identities, engine
    engine.dispose()


def create(client, identities, owner='owner', **extra):
    return client.post('/api/v1/classrooms', headers=identities[owner]['headers'], json={'name': ' Programming Lab ', 'subject': 'CS101', 'description': 'Demo class'} | extra)


def enroll(client, identities, room, student='student'):
    return client.post('/api/v1/classrooms/join', headers=identities[student]['headers'], json={'join_code': f" {room['join_code'].lower()} "})


def test_create_and_authorization(classroom_api):
    client, ids, _ = classroom_api
    room = create(client, ids)
    assert room.status_code == 201
    body = room.json()
    assert body['name'] == 'Programming Lab' and body['owner_id'] == str(ids['owner']['id'])
    assert len(body['join_code']) == 32
    assert create(client, ids, owner='student').status_code == 403
    assert client.post('/api/v1/classrooms', json={'name': 'x', 'subject': 'y'}).status_code == 401
    assert create(client, ids, owner_id=str(ids['other']['id'])).status_code == 422
    assert create(client, ids, join_code='fake').status_code == 422


def test_lists_details_join_and_privacy(classroom_api):
    client, ids, _ = classroom_api
    room = create(client, ids).json()
    create(client, ids, owner='other')
    assert len(client.get('/api/v1/classrooms', headers=ids['owner']['headers']).json()) == 1
    assert client.get('/api/v1/classrooms', headers=ids['student']['headers']).json() == []
    url = f"/api/v1/classrooms/{room['id']}"
    assert client.get(url, headers=ids['student']['headers']).status_code == 404
    assert client.get(url, headers=ids['other']['headers']).status_code == 404
    joined = enroll(client, ids, room)
    assert joined.status_code == 201
    assert 'join_code' not in joined.json()
    for path in [url, '/api/v1/classrooms']:
        result = client.get(path, headers=ids['student']['headers'])
        assert result.status_code == 200
        assert 'join_code' not in result.text and room['join_code'] not in result.text
    assert enroll(client, ids, room).status_code == 409
    assert enroll(client, ids, room, student='other').status_code == 403
    assert client.post('/api/v1/classrooms/join', headers=ids['stranger']['headers'], json={'join_code': '0'*32}).status_code == 404
    assert client.post('/api/v1/classrooms/join', headers=ids['stranger']['headers'], json={'join_code': 'invalid'}).status_code == 422
    assert client.post('/api/v1/classrooms/join', headers=ids['stranger']['headers'], json={'join_code': room['join_code'], 'student_id': str(ids['student']['id'])}).status_code == 422


def test_roster_remove_and_leave(classroom_api):
    client, ids, engine = classroom_api
    room = create(client, ids).json()
    enroll(client, ids, room)
    enroll(client, ids, room, 'stranger')
    url = f"/api/v1/classrooms/{room['id']}"
    roster = client.get(url + '/students', headers=ids['owner']['headers'])
    assert roster.status_code == 200 and len(roster.json()) == 2
    assert set(roster.json()[0]) == {'id', 'full_name', 'email', 'joined_at'}
    assert client.get(url + '/students', headers=ids['other']['headers']).status_code == 404
    assert client.get(url + '/students', headers=ids['student']['headers']).status_code == 403
    assert client.delete(url + f"/students/{ids['stranger']['id']}", headers=ids['other']['headers']).status_code == 404
    assert client.delete(url + f"/students/{ids['stranger']['id']}", headers=ids['owner']['headers']).status_code == 204
    with Session(engine) as db:
        assert db.get(User, ids['stranger']['id']) is not None
        assert db.scalar(select(func.count()).select_from(ClassroomMembership)) == 1
    assert client.post(url + '/leave', headers=ids['student']['headers']).status_code == 204
    assert client.post(url + '/leave', headers=ids['student']['headers']).status_code == 404
    assert client.get(url, headers=ids['student']['headers']).status_code == 404
    assert client.post(url + '/leave', headers=ids['owner']['headers']).status_code == 403


def test_patch_delete_cascade(classroom_api):
    client, ids, engine = classroom_api
    room = create(client, ids).json()
    enroll(client, ids, room)
    url = f"/api/v1/classrooms/{room['id']}"
    for name, expected in [('other', 404), ('student', 403)]:
        assert client.patch(url, headers=ids[name]['headers'], json={'name': 'changed'}).status_code == expected
        assert client.delete(url, headers=ids[name]['headers']).status_code == expected
    patched = client.patch(url, headers=ids['owner']['headers'], json={'name': 'New name', 'description': None})
    assert patched.status_code == 200 and patched.json()['name'] == 'New name'
    assert patched.json()['join_code'] == room['join_code']
    for data in [{}, {'name': None}, {'name': '  '}, {'owner_id': str(ids['other']['id'])}, {'join_code': 'a'}, {'subject': None}]:
        assert client.patch(url, headers=ids['owner']['headers'], json=data).status_code == 422
    assert client.get('/api/v1/classrooms/not-a-uuid', headers=ids['owner']['headers']).status_code == 422
    assert client.delete(url, headers=ids['owner']['headers']).status_code == 204
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(ClassroomMembership)) == 0
        assert db.scalar(select(func.count()).select_from(User)) == 4
    assert client.get(url, headers=ids['owner']['headers']).status_code == 404


def test_collision_retry_and_unique_constraints(classroom_api):
    client, ids, engine = classroom_api
    first = create(client, ids).json()
    with patch.object(service, 'generate_join_code', side_effect=[first['join_code'], 'F'*32]):
        second = create(client, ids)
        assert second.status_code == 201 and second.json()['join_code'] == 'F'*32
    with patch.object(service, 'generate_join_code', return_value=first['join_code']):
        assert create(client, ids).status_code == 503
    enroll(client, ids, first)
    from uuid import UUID
    with Session(engine) as db:
        db.add(ClassroomMembership(classroom_id=UUID(first['id']), student_id=ids['student']['id']))
        with pytest.raises(IntegrityError): db.commit()
        db.rollback()
        assert db.scalar(select(func.count()).select_from(Classroom)) == 2


def test_concurrent_join_violation_mapping():
    from types import SimpleNamespace
    db = Mock()
    db.scalar.side_effect = [SimpleNamespace(id=uuid4()), None]
    error = Exception('private details')
    error.sqlstate = '23505'
    error.diag = SimpleNamespace(constraint_name='uq_memberships_classroom_student')
    db.commit.side_effect = IntegrityError('insert', {}, error)
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as result:
        service.join_classroom(db, 'A'*32, uuid4())
    assert result.value.status_code == 409
    db.rollback.assert_called_once()


def test_classrooms_migration_roundtrip():
    engine = create_engine('sqlite://')
    with engine.begin() as connection:
        connection.exec_driver_sql('PRAGMA foreign_keys=ON')
        config = Config('alembic.ini'); config.attributes['connection'] = connection
        command.upgrade(config, '0003_classrooms')
        assert set(inspect(connection).get_table_names()) == {'users', 'classrooms', 'classroom_memberships', 'alembic_version'}
        assert connection.exec_driver_sql('SELECT version_num FROM alembic_version').scalar() == '0003_classrooms'
        command.downgrade(config, '0002_users')
        assert set(inspect(connection).get_table_names()) == {'users', 'alembic_version'}
    engine.dispose()
