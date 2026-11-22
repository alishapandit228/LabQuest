"""Freeze student activity context on each attempt; faculty-only review state."""
from alembic import op
import sqlalchemy as sa
revision='0008_integrity_context'
down_revision='0007_invitations_delivery'
branch_labels=None
depends_on=None


def upgrade():
    op.add_column('submissions',sa.Column('integrity_context',sa.JSON(),server_default='[]',nullable=False))
    op.add_column('submissions',sa.Column('alerts_examined',sa.Boolean(),server_default=sa.text('false'),nullable=False))


def downgrade():
    op.drop_column('submissions','alerts_examined')
    op.drop_column('submissions','integrity_context')
