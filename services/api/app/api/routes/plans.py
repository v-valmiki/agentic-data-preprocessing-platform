from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent import PlanAgent, ProposalError
from app.config import Settings, get_settings
from app.db import get_db_session
from app.dependencies import CurrentSession, get_session_store
from app.models import Dataset
from app.repositories import get_or_create_user
from app.schemas import PlanProposalResponse, PlanRequest
from app.session_store import SessionStore

router = APIRouter(prefix="/datasets", tags=["plans"])


@router.post("/{dataset_id}/plans/propose", response_model=PlanProposalResponse)
async def propose_plan(
    dataset_id: UUID,
    payload: PlanRequest,
    current_session: CurrentSession,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    session_store: Annotated[SessionStore, Depends(get_session_store)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PlanProposalResponse:
    user = await get_or_create_user(db, current_session.user_id)
    dataset = await db.scalar(select(Dataset).where(Dataset.id == dataset_id, Dataset.user_id == user.id))
    if not dataset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    agent = PlanAgent(settings)
    metadata = {"name": dataset.display_name, "format": dataset.source_format, "byte_size": dataset.byte_size,
        "row_count": dataset.row_count, "column_count": dataset.column_count, "profile": dataset.profile_json}
    try:
        proposal = await agent.propose(session_store.decrypt_provider_key(current_session), metadata, payload.instruction)
    except ProposalError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error
    return PlanProposalResponse.model_validate(proposal)
