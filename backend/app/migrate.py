"""Explicit deployment migration command; never invoked by API startup."""
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from app.core.config import get_settings
from app.db.session import build_engine


def main():
    command.upgrade(Config('alembic.ini'),'head')
    engine=build_engine(get_settings())
    try:
        with engine.begin() as connection:
            if connection.execute(text("SELECT 1 FROM pg_roles WHERE rolname='labquest_app'")).scalar():
                connection.execute(text('REVOKE ALL ON TABLE alembic_version FROM labquest_app'))
    finally:engine.dispose()


if __name__=='__main__':main()
