import unicodedata
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator


class RegisterInput(BaseModel):
    model_config = ConfigDict(extra='forbid', hide_input_in_errors=True)
    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=12, max_length=128)
    role: Literal['student', 'faculty']

    @field_validator('full_name')
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value or any(unicodedata.category(char).startswith('C') for char in value):
            raise ValueError('Full name must contain printable text')
        return value

    @field_validator('email', mode='after')
    @classmethod
    def normalize_email(cls, value):
        return str(value).strip().lower()


class LoginInput(BaseModel):
    model_config = ConfigDict(extra='forbid', hide_input_in_errors=True)
    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=128)

    @field_validator('email', mode='after')
    @classmethod
    def normalize_email(cls, value):
        return str(value).strip().lower()


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    full_name: str
    email: str
    role: Literal['student', 'faculty', 'admin']
    is_active: bool
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal['bearer'] = 'bearer'
    expires_in: int
