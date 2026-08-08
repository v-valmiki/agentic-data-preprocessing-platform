from typing import Any

import boto3
from botocore.config import Config

from app.config import Settings


class ArtifactStorage:
    """R2/S3 adapter. The browser uploads directly; API servers never proxy file bytes."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint_url,
            region_name=settings.r2_region,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            config=Config(signature_version="s3v4"),
        )

    def presign_upload(self, key: str, content_type: str) -> str:
        return self._client.generate_presigned_url(
            ClientMethod="put_object",
            Params={"Bucket": self._settings.artifact_bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=self._settings.direct_upload_ttl_seconds,
            HttpMethod="PUT",
        )

    def object_size(self, key: str) -> int:
        response: dict[str, Any] = self._client.head_object(Bucket=self._settings.artifact_bucket, Key=key)
        return int(response["ContentLength"])
