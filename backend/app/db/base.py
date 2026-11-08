from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Import future business models before using this metadata in Alembic."""
