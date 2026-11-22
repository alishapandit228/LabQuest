import json
from functools import lru_cache
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file='.env', env_file_encoding='utf-8', extra='ignore',
        hide_input_in_errors=True,
    )
    app_env: Literal['development', 'test', 'production'] = 'development'
    jwt_secret: SecretStr
    jwt_issuer: str = Field(default='labquest-api', min_length=1, max_length=120)
    jwt_expire_minutes: int = Field(default=30, ge=1, le=60)
    allow_faculty_registration: bool = False
    public_origin: str = 'http://localhost:5173'
    cookie_secure: bool = True
    sandbox_image: str = 'labquest-sandbox:local'
    docker_host: str = 'unix:///var/run/docker.sock'
    smtp_host: str = ''
    smtp_port: int = Field(default=587,ge=1,le=65535)
    smtp_user: str = ''
    smtp_password: SecretStr = SecretStr('')
    smtp_sender: str = ''
    database_url: SecretStr
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)

    @field_validator('public_origin')
    @classmethod
    def validate_public_origin(cls,value):
        origins=cls.parse_origins([value])
        if len(origins)!=1:raise ValueError('PUBLIC_ORIGIN must be one explicit HTTP(S) origin')
        return origins[0]

    @field_validator('jwt_secret')
    @classmethod
    def validate_jwt_secret(cls, value: SecretStr) -> SecretStr:
        raw = value.get_secret_value()
        if len(raw.encode('utf-8')) < 32 or 'CHANGE_ME' in raw or 'placeholder' in raw.lower():
            raise ValueError('JWT_SECRET must be a generated secret of at least 32 bytes; placeholders are not allowed')
        return value

    @field_validator('allow_faculty_registration')
    @classmethod
    def restrict_faculty_registration(cls, value, info):
        if value and info.data.get('app_env') == 'production':
            raise ValueError('Faculty self-registration must be disabled in production')
        return value

    @field_validator('database_url')
    @classmethod
    def validate_database_url(cls, value: SecretStr) -> SecretStr:
        try:
            url = make_url(value.get_secret_value())
            valid = url.drivername == 'postgresql+psycopg' and bool(url.host and url.database and url.username)
            # Accessing port validates malformed numeric ports without exposing the URL.
            if url.port is not None and not 1 <= url.port <= 65535:
                valid = False
        except (ArgumentError, ValueError):
            valid = False
        if not valid:
            raise ValueError('DATABASE_URL must be a valid postgresql+psycopg URL with user, host, and database')
        return value

    @field_validator('cors_origins', mode='before')
    @classmethod
    def parse_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            try:
                value = json.loads(value) if value.lstrip().startswith('[') else value.split(',')
            except json.JSONDecodeError:
                raise ValueError('CORS_ORIGINS must be a JSON array or comma-separated origins') from None
        if not isinstance(value, list) or any(not isinstance(origin, str) for origin in value):
            raise ValueError('CORS_ORIGINS must contain explicit HTTP(S) origins')
        origins = []
        for origin in value:
            origin = origin.strip()
            if not origin:
                continue
            try:
                parsed = urlsplit(origin)
                valid = (
                    parsed.scheme in ('http', 'https') and parsed.hostname
                    and '*' not in origin and not parsed.username and not parsed.password
                    and not parsed.path and not parsed.query and not parsed.fragment
                    and (parsed.port is None or 1 <= parsed.port <= 65535)
                )
            except ValueError:
                valid = False
            if not valid:
                raise ValueError('CORS_ORIGINS must contain origins only, without wildcards, credentials, or paths')
            if origin not in origins:
                origins.append(origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
