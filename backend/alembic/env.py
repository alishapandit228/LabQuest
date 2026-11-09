from alembic import context

from app.core.config import get_settings
from app.db.base import Base
from app.models import User  # Register model metadata for autogeneration.
from app.db.session import build_engine

# Import future model modules here so their tables populate Base.metadata.
# No business models are defined for this foundation.
target_metadata = Base.metadata
settings = get_settings()

if context.is_offline_mode():
    context.configure(
        url=settings.database_url.get_secret_value(), target_metadata=target_metadata,
        literal_binds=True, dialect_opts={'paramstyle': 'named'},
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    def migrate(connection):
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()

    supplied_connection = context.config.attributes.get('connection')
    if supplied_connection is not None:
        migrate(supplied_connection)
    else:
        engine = build_engine(settings)
        try:
            with engine.connect() as connection:
                migrate(connection)
        finally:
            engine.dispose()
