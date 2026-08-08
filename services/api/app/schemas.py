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
