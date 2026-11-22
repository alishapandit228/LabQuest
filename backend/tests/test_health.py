from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.config import Settings
from app.db.session import get_db
from app.main import create_app


@pytest.fixture
def app():
    return create_app(Settings(_env_file=None))


def test_health_without_database(app):
    app.state.session_factory = Mock(side_effect=AssertionError('Health must not request a session'))
    with TestClient(app) as client:
        assert app.title == 'LabQuest API'
        assert client.get('/api/v1/health').json() == {'status': 'healthy', 'application': 'labquest-api'}


@pytest.mark.parametrize('available', [True, False])
def test_readiness(app, available):
    db = Mock()
    if not available:
        db.execute.side_effect = OperationalError('SELECT 1', {}, Exception('DO_NOT_EXPOSE password url'))
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        response = client.get('/api/v1/ready')
    assert response.status_code == (200 if available else 503)
    assert response.json() == {'status': 'ready' if available else 'unavailable', 'application': 'labquest-api'}
    assert 'DO_NOT_EXPOSE' not in response.text
    assert str(db.execute.call_args.args[0]) == 'SELECT 1'


def test_programming_errors_are_not_hidden(app):
    db = Mock()
    db.execute.side_effect = RuntimeError('Programming error')
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client, pytest.raises(RuntimeError):
        client.get('/api/v1/ready')


def test_development_docs_and_explicit_cors():
    app = create_app(Settings(_env_file=None, app_env='development', cors_origins=['http://localhost:5175']))
    with TestClient(app) as client:
        assert client.get('/docs').status_code == 200
        allowed = client.get('/api/v1/health', headers={'Origin': 'http://localhost:5175'})
        denied = client.get('/api/v1/health', headers={'Origin': 'https://untrusted.example'})
        assert allowed.headers['access-control-allow-origin'] == 'http://localhost:5175'
        assert allowed.headers['access-control-allow-credentials'] == 'true'
        assert 'access-control-allow-origin' not in denied.headers


def test_production_docs_disabled():
    with TestClient(create_app(Settings(_env_file=None, app_env='production'))) as client:
        assert client.get('/docs').status_code == 404
