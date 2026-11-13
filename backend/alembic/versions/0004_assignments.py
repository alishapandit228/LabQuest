"""Weekly assignments, programs, private solutions and weighted test cases."""
from alembic import op
import sqlalchemy as sa

revision = '0004_assignments'
down_revision = '0003_classrooms'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('assignments',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('classroom_id', sa.Uuid(), sa.ForeignKey('classrooms.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('week_number', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(160), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('status', sa.String(16), server_default='draft', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint('week_number > 0', name='ck_assignments_week'),
        sa.CheckConstraint("status IN ('draft', 'published')", name='ck_assignments_status'))
    op.create_index('ix_assignments_classroom_id', 'assignments', ['classroom_id'])
    op.create_table('programs',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('assignment_id', sa.Uuid(), sa.ForeignKey('assignments.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(160), nullable=False),
        sa.Column('problem_statement', sa.Text(), nullable=False),
        sa.Column('hints', sa.Text(), nullable=False),
        sa.Column('allowed_languages', sa.JSON(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('marks', sa.Numeric(10, 2), nullable=True),
        sa.CheckConstraint('position >= 0', name='ck_program_position'),
        sa.CheckConstraint('marks IS NULL OR marks > 0', name='ck_program_marks'))
    op.create_index('ix_programs_assignment_id', 'programs', ['assignment_id'])
    op.create_table('reference_solutions',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('program_id', sa.Uuid(), sa.ForeignKey('programs.id', ondelete='CASCADE'), nullable=False),
        sa.Column('language', sa.String(8), nullable=False),
        sa.Column('code', sa.Text(), nullable=False),
        sa.UniqueConstraint('program_id', 'language', name='uq_solution_language'),
        sa.CheckConstraint("language IN ('C', 'C++', 'Java', 'Python')", name='ck_solution_language'))
    op.create_index('ix_reference_solutions_program_id', 'reference_solutions', ['program_id'])
    op.create_table('test_cases',
        sa.Column('id', sa.Uuid(), primary_key=True),
        sa.Column('program_id', sa.Uuid(), sa.ForeignKey('programs.id', ondelete='CASCADE'), nullable=False),
        sa.Column('input', sa.Text(), nullable=False),
        sa.Column('expected_output', sa.Text(), nullable=False),
        sa.Column('visibility', sa.String(8), nullable=False),
        sa.Column('marks', sa.Numeric(10, 2), nullable=False),
        sa.CheckConstraint('marks > 0', name='ck_test_marks'),
        sa.CheckConstraint("visibility IN ('public', 'private')", name='ck_test_visibility'))
    op.create_index('ix_test_cases_program_id', 'test_cases', ['program_id'])


def downgrade():
    for table in ['test_cases', 'reference_solutions', 'programs', 'assignments']:
        op.drop_index(f'ix_{table}_' + ('program_id' if table in ['test_cases', 'reference_solutions'] else 'assignment_id' if table == 'programs' else 'classroom_id'), table_name=table)
        op.drop_table(table)
