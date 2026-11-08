import pytest
from pydantic import ValidationError

from app.core.config import Settings

URL = 'postgresql+psycopg://test:DO_NOT_EXPOSE@localhost/test'


def test_defaults_and_secret_redaction(monkeypatch):
    monkeypatch.delenv('APP_ENV')
    settings = Settings(_env_file=None, database_url=URL)
    assert settings.app_env == 'development'
    assert settings.cors_origins == []
    assert 'DO_NOT_EXPOSE' not in repr(settings)


@pytest.mark.parametrize('origins', [
    'http://localhost:5175, https://example.edu',
    '["http://localhost:5175", "https://example.edu"]',
])
def test_cors_parsing(origins):
    settings = Settings(_env_file=None, database_url=URL, cors_origins=origins)
    assert settings.cors_origins == ['http://localhost:5175', 'https://example.edu']


@pytest.mark.parametrize('origin', ['*', 'https://*.example.edu', 'https://example.edu/path', 'https://user:pass@example.edu', '[broken', '[42]'])
def test_cors_rejects_unsafe_origins(origin):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, database_url=URL, cors_origins=origin)


def test_required_database_url(monkeypatch):
    monkeypatch.delenv('DATABASE_URL')
    with pytest.raises(ValidationError, match='database_url'):
        Settings(_env_file=None)


@pytest.mark.parametrize('url', ['sqlite:///test', 'postgresql+psycopg://test:DO_NOT_EXPOSE@localhost:bad/test'])
def test_invalid_url_errors_are_safe(url):
    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None, database_url=url)
    assert 'DO_NOT_EXPOSE' not in str(error.value)
