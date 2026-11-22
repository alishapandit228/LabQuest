import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Numeric, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Assignment(Base):
    __tablename__ = 'assignments'
    __table_args__ = (CheckConstraint('week_number > 0', name='ck_assignments_week'), CheckConstraint("status IN ('draft', 'published')", name='ck_assignments_status'))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    classroom_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('classrooms.id', ondelete='RESTRICT'), index=True)
    week_number: Mapped[int]
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default='')
    deadline: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default='draft', server_default='draft')
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Program(Base):
    __tablename__ = 'programs'
    __table_args__ = (CheckConstraint('position >= 0', name='ck_program_position'), CheckConstraint('marks IS NULL OR marks > 0', name='ck_program_marks'))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    assignment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('assignments.id', ondelete='CASCADE'), index=True)
    title: Mapped[str] = mapped_column(String(160))
    problem_statement: Mapped[str] = mapped_column(Text)
    input_format: Mapped[str] = mapped_column(Text, default='')
    output_format: Mapped[str] = mapped_column(Text, default='')
    constraints: Mapped[str] = mapped_column(Text, default='')
    explanation_prompt: Mapped[str] = mapped_column(Text, default='Explain your algorithm and its complexity.')
    hints: Mapped[str] = mapped_column(Text, default='')
    allowed_languages: Mapped[list[str]] = mapped_column(JSON)
    position: Mapped[int]
    marks: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)


class ReferenceSolution(Base):
    __tablename__ = 'reference_solutions'
    __table_args__ = (UniqueConstraint('program_id', 'language', name='uq_solution_language'), CheckConstraint("language IN ('C', 'C++', 'Java', 'Python')", name='ck_solution_language'))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('programs.id', ondelete='CASCADE'), index=True)
    language: Mapped[str] = mapped_column(String(8))
    code: Mapped[str] = mapped_column(Text)


class TestCase(Base):
    __tablename__ = 'test_cases'
    __table_args__ = (CheckConstraint('marks > 0', name='ck_test_marks'), CheckConstraint("visibility IN ('public', 'private')", name='ck_test_visibility'))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('programs.id', ondelete='CASCADE'), index=True)
    input: Mapped[str] = mapped_column(Text)
    expected_output: Mapped[str] = mapped_column(Text)
    visibility: Mapped[str] = mapped_column(String(8))
    marks: Mapped[Decimal] = mapped_column(Numeric(10, 2))
