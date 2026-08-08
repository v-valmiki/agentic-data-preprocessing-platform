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
    redis_url: str = "redis://localhost:6379/0"
    session_cookie_name: str = "adpp_session"
    session_ttl_seconds: int = Field(default=28_800, ge=300, le=86_400)
    oauth_state_ttl_seconds: int = Field(default=600, ge=60, le=3_600)
    fernet_key: str
    session_signing_secret: str = Field(min_length=32)
    openrouter_client_id: str = Field(min_length=1)
    openrouter_callback_url: str
    openrouter_auth_url: str = "https://openrouter.ai/auth"
    openrouter_token_url: str = "https://openrouter.ai/api/v1/auth/keys"
    default_model: str = "openai/gpt-4.1-mini"

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip()]
        return [origin.rstrip("/") for origin in value]

    @property
    def cookie_secure(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
