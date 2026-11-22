from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.db.base import Base
from app.db.session import get_db


@pytest.mark.parametrize('failure', [False, True])
def test_session_cleanup(failure):
    manager = MagicMock()
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(session_factory=manager)))
    dependency = get_db(request)
    assert next(dependency) is manager.return_value.__enter__.return_value
    if failure:
        with pytest.raises(RuntimeError):
            dependency.throw(RuntimeError('endpoint failure'))
    else:
        dependency.close()
    manager.return_value.__exit__.assert_called_once()


def test_alembic_baseline_and_offline_roundtrip(tmp_path):
    config = Config('alembic.ini')
    script = ScriptDirectory.from_config(config)
    assert script.get_current_head() == '0008_integrity_context'
    revision = script.get_revision('0001_foundation')
    assert revision.down_revision is None
    assert set(Base.metadata.tables) >= {'users', 'classrooms', 'classroom_memberships', 'assignments', 'programs', 'reference_solutions', 'test_cases'}
    # Execute empty migration functions in offline PostgreSQL mode, not a live DB.
    with (tmp_path / 'migration.sql').open('w') as output:
        config.output_buffer = output
        command.upgrade(config, '0004_assignments', sql=True)
        command.downgrade(config, '0004_assignments:base', sql=True)
    sql = (tmp_path / 'migration.sql').read_text()
    assert '0001_foundation' in sql
    assert 'CREATE TABLE alembic_version' in sql
    assert 'labquest_user' not in sql
    assert 'CREATE TABLE users' in sql
    for table in ['assignments', 'programs', 'reference_solutions', 'test_cases']:
        assert f'CREATE TABLE {table}' in sql
    assert 'UUID' in sql
    assert 'CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email))' in sql
