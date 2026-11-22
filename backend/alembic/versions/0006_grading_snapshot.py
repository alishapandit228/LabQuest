"""Freeze grading cases at submission admission; never return this column to students."""
from alembic import op
import sqlalchemy as sa
revision='0006_grading_snapshot'
down_revision='0005_mvp'
branch_labels=None
depends_on=None


def upgrade():
    op.add_column('submissions',sa.Column('grading_cases',sa.JSON(),server_default='[]',nullable=False))


def downgrade():
    op.drop_column('submissions','grading_cases')
