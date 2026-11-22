"""Expiring email-bound classroom invitations and optional notification email delivery."""
from alembic import op
import sqlalchemy as sa
revision='0007_invitations_delivery'
down_revision='0006_grading_snapshot'
branch_labels=None
depends_on=None


def upgrade():
    op.create_table('classroom_invitations',
        sa.Column('id',sa.Uuid(),primary_key=True),
        sa.Column('classroom_id',sa.Uuid(),sa.ForeignKey('classrooms.id',ondelete='CASCADE'),nullable=False),
        sa.Column('email',sa.String(254),nullable=False),
        sa.Column('token_hash',sa.String(64),nullable=False,unique=True),
        sa.Column('expires_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('accepted_at',sa.DateTime(timezone=True),nullable=True))
    op.create_index('ix_classroom_invitations_classroom_id','classroom_invitations',['classroom_id'])
    op.add_column('notifications',sa.Column('email_attempts',sa.Integer(),server_default='0',nullable=False))
    op.add_column('notifications',sa.Column('emailed_at',sa.DateTime(timezone=True),nullable=True))
    op.add_column('notifications',sa.Column('next_email_at',sa.DateTime(timezone=True),nullable=True))


def downgrade():
    op.drop_column('notifications','next_email_at')
    op.drop_column('notifications','emailed_at')
    op.drop_column('notifications','email_attempts')
    op.drop_index('ix_classroom_invitations_classroom_id',table_name='classroom_invitations')
    op.drop_table('classroom_invitations')
