from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.config import Settings, get_settings
from app.storage import ArtifactStorage

router = APIRouter(prefix="/artifacts", tags=["artifacts"])


def get_storage(request: Request) -> ArtifactStorage:
    return request.app.state.artifact_storage


@router.put("/uploads/{token}", status_code=status.HTTP_204_NO_CONTENT)
async def upload_local_artifact(
    token: str,
    request: Request,
    storage: Annotated[ArtifactStorage, Depends(get_storage)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    if settings.artifact_storage_mode != "local":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    content = await request.body()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Upload too large.")
    try:
        storage.store_local_upload(token, content)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid upload ticket.") from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)
