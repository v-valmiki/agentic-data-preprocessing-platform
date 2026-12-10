import base64
import hashlib
import hmac
import time
from pathlib import Path
from typing import Any

import boto3
from botocore.config import Config

from app.config import Settings


class ArtifactStorage:
    """R2/S3 adapter. The browser uploads directly; API servers never proxy file bytes."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client = None
        if settings.artifact_storage_mode == "s3":
            self._client = boto3.client(
                "s3",
                endpoint_url=settings.r2_endpoint_url,
                region_name=settings.r2_region,
                aws_access_key_id=settings.r2_access_key_id,
                aws_secret_access_key=settings.r2_secret_access_key,
                config=Config(signature_version="s3v4"),
            )

    def presign_upload(self, key: str, content_type: str) -> str:
        if self._settings.artifact_storage_mode == "local":
            expires = int(time.time()) + self._settings.direct_upload_ttl_seconds
            payload = f"{expires}:{key}"
            encoded = base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=")
            signature = hmac.new(
                self._settings.session_signing_secret.encode(), payload.encode(), hashlib.sha256
            ).hexdigest()
            return (
                f"{self._settings.web_app_url.rstrip('/')}/api/control"
                f"{self._settings.api_prefix}/artifacts/uploads/{encoded}.{signature}"
            )
        assert self._client is not None
        return self._client.generate_presigned_url(
            ClientMethod="put_object",
            Params={"Bucket": self._settings.artifact_bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=self._settings.direct_upload_ttl_seconds,
            HttpMethod="PUT",
        )

    def object_size(self, key: str) -> int:
        if self._settings.artifact_storage_mode == "local":
            return self._local_path(key).stat().st_size
        assert self._client is not None
        response: dict[str, Any] = self._client.head_object(Bucket=self._settings.artifact_bucket, Key=key)
        return int(response["ContentLength"])

    def store_local_upload(self, token: str, content: bytes) -> None:
        encoded, separator, signature = token.partition(".")
        if not separator:
            raise ValueError("Invalid upload token")
        padding = "=" * (-len(encoded) % 4)
        payload = base64.urlsafe_b64decode(f"{encoded}{padding}").decode()
        expected = hmac.new(
            self._settings.session_signing_secret.encode(), payload.encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("Invalid upload signature")
        expires_raw, separator, key = payload.partition(":")
        if not separator or int(expires_raw) < int(time.time()):
            raise ValueError("Expired upload token")
        destination = self._local_path(key)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(content)

    def _local_path(self, key: str) -> Path:
        root = Path(self._settings.local_artifact_path).resolve()
        destination = (root / key).resolve()
        if root != destination and root not in destination.parents:
            raise ValueError("Invalid artifact key")
        return destination
