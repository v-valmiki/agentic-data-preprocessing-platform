import hashlib
import hmac
import json
import secrets
from base64 import urlsafe_b64encode
from dataclasses import asdict, dataclass

from cryptography.fernet import Fernet
from redis.asyncio import Redis

from app.config import Settings


@dataclass(frozen=True)
class SessionRecord:
    user_id: str
    encrypted_provider_key: str


class SessionStore:
    """Stores encrypted, expiring provider credentials outside the browser and database."""

    def __init__(self, redis: Redis, settings: Settings) -> None:
        self._redis = redis
        self._settings = settings
        self._fernet = Fernet(settings.fernet_key.encode())

    async def create_oauth_state(self, next_path: str) -> tuple[str, str]:
        state = secrets.token_urlsafe(32)
        code_verifier = secrets.token_urlsafe(64)
        code_challenge = urlsafe_b64encode(hashlib.sha256(code_verifier.encode()).digest()).decode().rstrip("=")
        await self._redis.set(
            f"oauth-state:{state}",
            json.dumps({"next_path": next_path, "code_verifier": code_verifier}),
            ex=self._settings.oauth_state_ttl_seconds,
        )
        return state, code_challenge

    async def consume_oauth_state(self, state: str) -> tuple[str, str] | None:
        key = f"oauth-state:{state}"
        async with self._redis.pipeline(transaction=True) as pipeline:
            pipeline.get(key)
            pipeline.delete(key)
            value, _ = await pipeline.execute()
        if not value:
            return None
        payload = json.loads(value)
        verifier = payload.get("code_verifier")
        if not isinstance(verifier, str) or not verifier:
            return None
        return str(payload.get("next_path", "/workspace")), verifier

    async def create_session(self, provider_key: str) -> tuple[str, SessionRecord]:
        session_id = secrets.token_urlsafe(48)
        user_id = self._stable_user_id(provider_key)
        session = SessionRecord(
            user_id=user_id,
            encrypted_provider_key=self._fernet.encrypt(provider_key.encode()).decode(),
        )
        await self._redis.set(
            f"session:{session_id}",
            json.dumps(asdict(session)),
            ex=self._settings.session_ttl_seconds,
        )
        return session_id, session

    async def get_session(self, session_id: str | None) -> SessionRecord | None:
        if not session_id:
            return None
        value = await self._redis.get(f"session:{session_id}")
        if not value:
            return None
        await self._redis.expire(f"session:{session_id}", self._settings.session_ttl_seconds)
        payload = json.loads(value)
        return SessionRecord(**payload)

    async def delete_session(self, session_id: str | None) -> None:
        if session_id:
            await self._redis.delete(f"session:{session_id}")

    def decrypt_provider_key(self, session: SessionRecord) -> str:
        return self._fernet.decrypt(session.encrypted_provider_key.encode()).decode()

    def _stable_user_id(self, provider_key: str) -> str:
        digest = hmac.new(
            self._settings.session_signing_secret.encode(),
            provider_key.encode(),
            hashlib.sha256,
        ).hexdigest()
        return f"openrouter:{digest}"
