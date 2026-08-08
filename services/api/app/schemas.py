from datetime import datetime
from uuid import UUID

from typing import Any, Literal
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "api"


class AuthenticatedUser(BaseModel):
    id: str
    provider: str = "openrouter"
    default_model: str


class AuthStatusResponse(BaseModel):
    authenticated: bool
    user: AuthenticatedUser | None = None


class OpenRouterStartResponse(BaseModel):
    authorization_url: str


class OAuthCallbackResponse(BaseModel):
    next_path: str = Field(pattern=r"^/[A-Za-z0-9_/?=&.-]*$")


class UploadRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=128)
    byte_size: int = Field(gt=0)


class DatasetResponse(BaseModel):
    id: UUID
    display_name: str
    source_format: str
    byte_size: int
    status: str
    row_count: int | None
    column_count: int | None
    created_at: datetime


class UploadResponse(BaseModel):
    dataset: DatasetResponse
    upload_url: str
    upload_headers: dict[str, str] = Field(default_factory=dict)


class UploadCompletionResponse(BaseModel):
    dataset: DatasetResponse


class PlanRequest(BaseModel):
    instruction: str = Field(min_length=8, max_length=2_000)


class ClarificationQuestion(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    question: str = Field(min_length=1, max_length=1_000)
    options: list[str] = Field(default_factory=list, max_length=8)


class PlanProposalResponse(BaseModel):
    kind: Literal["plan", "clarification"]
    summary: str | None = Field(default=None, max_length=1_000)
    plan: dict[str, Any] | None = None
    questions: list[ClarificationQuestion] = Field(default_factory=list, max_length=5)
