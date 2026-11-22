"""Opt-in PostgreSQL round trip, isolated in a rolled-back private schema."""
import os
from uuid import uuid4
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text


def test_postgres_mvp_upgrade_preserves_existing_users():
    url = os.environ.get('LABQUEST_MIGRATION_URL')
    if not url:
        pytest.skip('Set LABQUEST_MIGRATION_URL to a disposable PostgreSQL database')
    engine = create_engine(url, hide_parameters=True)
    schema = 'migration_test_' + uuid4().hex
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                connection.execute(text(f'CREATE SCHEMA "{schema}"'))
                connection.execute(text(f'SET LOCAL search_path TO "{schema}"'))
                config = Config('alembic.ini')
                config.attributes['connection'] = connection
                command.upgrade(config, '0004_assignments')
                connection.execute(text("INSERT INTO users (id,full_name,email,password_hash,role,is_active) VALUES (:id,'Preserved user','preserved@example.edu','not-a-credential','student',true)"), {'id': uuid4()})
                command.upgrade(config, 'head')
                assert connection.execute(text('SELECT full_name FROM users')).scalar() == 'Preserved user'
                assert connection.execute(text('SELECT version_num FROM alembic_version')).scalar() == '0008_integrity_context'
                command.check(config)
                command.downgrade(config, '0004_assignments')
                assert connection.execute(text('SELECT count(*) FROM users')).scalar() == 1
                command.upgrade(config, 'head')
                command.check(config)
            finally:
                transaction.rollback()
    finally:
        engine.dispose()
