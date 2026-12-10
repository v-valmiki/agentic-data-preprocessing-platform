from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded exclusively from the environment."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api/v1"
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    web_app_url: str = "http://localhost:3000"
    database_url: str
    redis_url: str = "redis://localhost:6379/0"
    artifact_bucket: str = Field(min_length=3)
    artifact_storage_mode: Literal["s3", "local"] = "s3"
    local_artifact_path: str = "/tmp/numa-artifacts"
    r2_endpoint_url: str
    r2_region: str = "auto"
    r2_access_key_id: str = Field(min_length=1)
    r2_secret_access_key: str = Field(min_length=1)
    direct_upload_ttl_seconds: int = Field(default=900, ge=60, le=3_600)
    max_upload_bytes: int = Field(default=5_368_709_120, ge=1, le=5_368_709_120)
    session_cookie_name: str = "adpp_session"
    session_ttl_seconds: int = Field(default=28_800, ge=300, le=86_400)
    oauth_state_ttl_seconds: int = Field(default=600, ge=60, le=3_600)
    fernet_key: str
    session_signing_secret: str = Field(min_length=32)
    openrouter_client_id: str = ""
    openrouter_callback_url: str
    openrouter_auth_url: str = "https://openrouter.ai/auth"
    openrouter_token_url: str = "https://openrouter.ai/api/v1/auth/keys"
    default_model: str = "openai/gpt-4.1-mini"
    openrouter_api_url: str = "https://openrouter.ai/api/v1/chat/completions"

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip()]
        return [origin.rstrip("/") for origin in value]

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @property
    def cookie_secure(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
