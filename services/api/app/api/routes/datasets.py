from datetime import UTC, datetime, timedelta
from pathlib import PurePath
from typing import Annotated
from uuid import UUID, uuid4

from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.db import get_db_session
from app.dependencies import CurrentSession
from app.models import Dataset
from app.repositories import get_or_create_user
from app.schemas import DatasetResponse, UploadCompletionResponse, UploadRequest, UploadResponse
from app.storage import ArtifactStorage

router = APIRouter(prefix="/datasets", tags=["datasets"])

ALLOWED_FORMATS = {
    ".csv": "text/csv", ".tsv": "text/tab-separated-values", ".json": "application/json",
    ".ndjson": "application/x-ndjson", ".parquet": "application/vnd.apache.parquet",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xls": "application/vnd.ms-excel",
}


def get_storage(request: Request) -> ArtifactStorage:
    return request.app.state.artifact_storage


def serialize(dataset: Dataset) -> DatasetResponse:
    return DatasetResponse(id=dataset.id, display_name=dataset.display_name, source_format=dataset.source_format,
        byte_size=dataset.byte_size, status=dataset.status, row_count=dataset.row_count,
        column_count=dataset.column_count, created_at=dataset.created_at)


@router.post("/uploads", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
async def create_upload(payload: UploadRequest, current_session: CurrentSession,
    db: Annotated[AsyncSession, Depends(get_db_session)], storage: Annotated[ArtifactStorage, Depends(get_storage)],
    settings: Annotated[Settings, Depends(get_settings)]) -> UploadResponse:
    filename = PurePath(payload.filename).name
    suffix = PurePath(filename).suffix.lower()
    expected_content_type = ALLOWED_FORMATS.get(suffix)
    if not expected_content_type:
        raise HTTPException(status_code=415, detail="Unsupported file format.")
    if payload.byte_size > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="File exceeds the 5 GB upload limit.")
    if payload.content_type not in {expected_content_type, "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Content type does not match file extension.")
    user = await get_or_create_user(db, current_session.user_id)
    dataset_id = uuid4()
    storage_key = f"users/{user.id}/datasets/{dataset_id}/source{suffix}"
    dataset = Dataset(id=dataset_id, user_id=user.id, display_name=filename, source_format=suffix.removeprefix("."),
        content_type=expected_content_type, byte_size=payload.byte_size, storage_key=storage_key,
        expires_at=datetime.now(UTC) + timedelta(days=30))
    db.add(dataset)
    await db.commit()
    await db.refresh(dataset)
    return UploadResponse(dataset=serialize(dataset), upload_url=storage.presign_upload(storage_key, expected_content_type), upload_headers={"Content-Type": expected_content_type})


@router.post("/{dataset_id}/upload-complete", response_model=UploadCompletionResponse)
async def complete_upload(dataset_id: UUID, current_session: CurrentSession,
    db: Annotated[AsyncSession, Depends(get_db_session)], storage: Annotated[ArtifactStorage, Depends(get_storage)]) -> UploadCompletionResponse:
    user = await get_or_create_user(db, current_session.user_id)
    dataset = await db.scalar(select(Dataset).where(Dataset.id == dataset_id, Dataset.user_id == user.id))
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    try:
        uploaded_size = storage.object_size(dataset.storage_key)
    except (ClientError, FileNotFoundError, ValueError) as error:
        raise HTTPException(status_code=409, detail="Upload is not available yet.") from error
    if uploaded_size != dataset.byte_size:
        raise HTTPException(status_code=400, detail="Uploaded size does not match the declared file size.")
    dataset.status = "profile_queued"
    dataset.last_accessed_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(dataset)
    return UploadCompletionResponse(dataset=serialize(dataset))


@router.get("", response_model=list[DatasetResponse])
async def list_datasets(current_session: CurrentSession,
    db: Annotated[AsyncSession, Depends(get_db_session)]) -> list[DatasetResponse]:
    user = await get_or_create_user(db, current_session.user_id)
    datasets = await db.scalars(select(Dataset).where(Dataset.user_id == user.id).order_by(Dataset.created_at.desc()).limit(100))
    return [serialize(dataset) for dataset in datasets]
