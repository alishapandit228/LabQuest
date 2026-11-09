import unicodedata
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class ClassroomCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=120)
    subject: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=5000)

    @field_validator('name', 'subject')
    @classmethod
    def printable_text(cls, value):
        value = value.strip()
        if not value or any(unicodedata.category(char).startswith('C') for char in value):
            raise ValueError('Provide nonempty printable text')
        return value


class ClassroomPatch(ClassroomCreate):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    subject: str | None = Field(default=None, min_length=1, max_length=160)

    @field_validator('name', 'subject', mode='before')
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError('This field cannot be null')
        return value

    @model_validator(mode='after')
    def nonempty_update(self):
        if not self.model_fields_set:
            raise ValueError('Provide at least one field to update')
        return self


class JoinInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    join_code: str = Field(pattern=r'^[A-F0-9]{32}$')

    @field_validator('join_code', mode='before')
    @classmethod
    def normalize(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


class ClassroomResponse(BaseModel):
    id: UUID
    name: str
    subject: str
    description: str | None
    owner_id: UUID
    created_at: datetime
    updated_at: datetime
    join_code: str | None = None


class StudentResponse(BaseModel):
    id: UUID
    full_name: str
    email: str
    joined_at: datetime
