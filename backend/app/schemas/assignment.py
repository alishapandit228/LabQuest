from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Language = Literal['C', 'C++', 'Java', 'Python']
Marks = Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2, allow_inf_nan=False)]


class StrictInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=False)


class AssignmentCreate(StrictInput):
    week_number: int = Field(gt=0, le=1000, strict=True)
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default='', max_length=20000)

    @field_validator('title')
    @classmethod
    def title_not_blank(cls, value):
        if not value.strip():
            raise ValueError('Title cannot be blank')
        return value.strip()


class AssignmentPatch(AssignmentCreate):
    week_number: int | None = Field(default=None, gt=0, le=1000, strict=True)
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=20000)

    @field_validator('week_number', 'title', 'description', mode='before')
    @classmethod
    def no_null(cls, value):
        if value is None:
            raise ValueError('Null is not allowed')
        return value

    @model_validator(mode='after')
    def nonempty(self):
        if not self.model_fields_set:
            raise ValueError('Provide fields to update')
        return self


class SolutionInput(StrictInput):
    language: Language
    code: str = Field(min_length=1, max_length=100000)

    @field_validator('code')
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError('Solution cannot be blank')
        return value


class CaseInput(StrictInput):
    input: str = Field(default='', max_length=100000)
    expected_output: str = Field(max_length=100000)
    visibility: Literal['public', 'private'] = Field(
        description="Use public for student-visible samples; hidden is accepted as an alias for private. Responses use private.",
    )
    marks: Marks

    @field_validator('visibility', mode='before', json_schema_input_type=Literal['public', 'private', 'hidden'])
    @classmethod
    def normalize_visibility(cls, value):
        # Preserve the existing database constraint and existing API clients.
        # Never normalize an unknown value to public.
        return 'private' if value == 'hidden' else value


class ProgramInput(StrictInput):
    title: str = Field(min_length=1, max_length=160)
    problem_statement: str = Field(min_length=1, max_length=50000)
    hints: str = Field(default='', max_length=10000)
    allowed_languages: list[Language] = Field(min_length=1, max_length=4)
    marks: Marks | None = None
    reference_solutions: list[SolutionInput] = Field(default_factory=list, max_length=4)
    test_cases: list[CaseInput] = Field(default_factory=list, max_length=100)

    @field_validator('title', 'problem_statement')
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError('Text cannot be blank')
        return value

    @model_validator(mode='after')
    def valid_languages(self):
        if len(set(self.allowed_languages)) != len(self.allowed_languages):
            raise ValueError('Duplicate languages')
        solutions = [solution.language for solution in self.reference_solutions]
        if len(set(solutions)) != len(solutions) or not set(solutions) <= set(self.allowed_languages):
            raise ValueError('Solutions must be unique and use permitted languages')
        return self


class ReorderInput(StrictInput):
    program_ids: list[UUID] = Field(max_length=100)


class StudentProgram(BaseModel):
    id: UUID
    title: str
    problem_statement: str
    hints: str
    allowed_languages: list[Language]
    position: int
    marks: Decimal | None
    test_cases: list[CaseInput]


class FacultyProgram(StudentProgram):
    reference_solutions: list[SolutionInput]


class StudentAssignment(BaseModel):
    id: UUID
    classroom_id: UUID
    week_number: int
    title: str
    description: str
    status: Literal['draft', 'published']
    created_at: datetime
    updated_at: datetime
    programs: list[StudentProgram]


class FacultyAssignment(StudentAssignment):
    programs: list[FacultyProgram]
