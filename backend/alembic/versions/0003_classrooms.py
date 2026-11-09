"""Classrooms and student memberships."""
from alembic import op
import sqlalchemy as sa

revision = '0003_classrooms'
down_revision = '0002_users'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'classrooms',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('subject', sa.String(160), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('join_code', sa.String(32), nullable=False),
        sa.Column('owner_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('join_code', name='uq_classrooms_join_code'),
    )
    op.create_index('ix_classrooms_owner_id', 'classrooms', ['owner_id'])
    op.create_table(
        'classroom_memberships',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('classroom_id', sa.Uuid(), sa.ForeignKey('classrooms.id', ondelete='CASCADE'), nullable=False),
        sa.Column('student_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('joined_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('classroom_id', 'student_id', name='uq_memberships_classroom_student'),
    )
    op.create_index('ix_classroom_memberships_student_id', 'classroom_memberships', ['student_id'])


def downgrade():
    op.drop_index('ix_classroom_memberships_student_id', table_name='classroom_memberships')
    op.drop_table('classroom_memberships')
    op.drop_index('ix_classrooms_owner_id', table_name='classrooms')
    op.drop_table('classrooms')
