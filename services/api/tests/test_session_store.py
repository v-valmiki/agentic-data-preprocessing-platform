import base64
import hashlib
import json
import os

import pytest
from cryptography.fernet import Fernet

from app.config import Settings
from app.session_store import SessionStore


class FakeRedis:
    def __init__(self) -> None:
        self.values: dict[str, str] = {}

    async def set(self, key: str, value: str, ex: int) -> None:
        self.values[key] = value

    async def get(self, key: str) -> str | None:
        return self.values.get(key)

    async def delete(self, key: str) -> None:
        self.values.pop(key, None)

    async def expire(self, key: str, seconds: int) -> None:
        return None

@pytest.fixture
def settings() -> Settings:
    return Settings(
        database_url="postgresql+asyncpg://localhost/test",
        artifact_bucket="test-artifacts",
        r2_endpoint_url="http://localhost:9000",
        r2_access_key_id="test-access-key",
        r2_secret_access_key="test-secret-key",
        web_app_url="http://localhost:3000",
        fernet_key=Fernet.generate_key().decode(),
        session_signing_secret="x" * 48,
        openrouter_client_id="test-client",
        openrouter_callback_url="http://localhost/callback",
    )


@pytest.mark.asyncio
async def test_provider_key_is_encrypted_and_session_is_readable(settings: Settings) -> None:
    store = SessionStore(FakeRedis(), settings)  # type: ignore[arg-type]
    session_id, session = await store.create_session("sk-or-test-secret")

    assert "sk-or-test-secret" not in session.encrypted_provider_key
    assert session_id
    assert store.decrypt_provider_key(session) == "sk-or-test-secret"


@pytest.mark.asyncio
async def test_user_identity_is_stable_without_storing_raw_key(settings: Settings) -> None:
    store = SessionStore(FakeRedis(), settings)  # type: ignore[arg-type]
    _, first = await store.create_session("sk-or-test-secret")
    _, second = await store.create_session("sk-or-test-secret")

    assert first.user_id == second.user_id
    assert "sk-or-test-secret" not in first.user_id


@pytest.mark.asyncio
async def test_oauth_state_stores_a_pkce_verifier(settings: Settings) -> None:
    redis = FakeRedis()
    store = SessionStore(redis, settings)  # type: ignore[arg-type]

    state, challenge = await store.create_oauth_state("/workspace")
    payload = json.loads(redis.values[f"oauth-state:{state}"])
    expected = base64.urlsafe_b64encode(
        hashlib.sha256(payload["code_verifier"].encode()).digest()
    ).decode().rstrip("=")

    assert payload["next_path"] == "/workspace"
    assert challenge == expected
