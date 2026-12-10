from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse

from app.config import Settings, get_settings
from app.dependencies import get_session_store
from app.schemas import AuthStatusResponse, AuthenticatedUser, OpenRouterStartResponse
from app.session_store import SessionStore

router = APIRouter(prefix="/auth", tags=["authentication"])


def _validate_next_path(next_path: str) -> str:
    if not next_path.startswith("/") or next_path.startswith("//"):
        return "/workspace"
    return next_path


@router.get("/openrouter", response_model=OpenRouterStartResponse)
async def start_openrouter_auth(
    session_store: Annotated[SessionStore, Depends(get_session_store)],
    settings: Annotated[Settings, Depends(get_settings)],
    next_path: str = Query(default="/workspace", max_length=512),
) -> OpenRouterStartResponse:
    state, code_challenge = await session_store.create_oauth_state(_validate_next_path(next_path))
    query = urlencode(
        {
            "callback_url": settings.openrouter_callback_url,
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            "key_label": "Numa",
        }
    )
    return OpenRouterStartResponse(authorization_url=f"{settings.openrouter_auth_url}?{query}")


@router.get("/openrouter/callback", include_in_schema=False)
async def complete_openrouter_auth(
    session_store: Annotated[SessionStore, Depends(get_session_store)],
    settings: Annotated[Settings, Depends(get_settings)],
    code: str = Query(min_length=1, max_length=4096),
    state: str = Query(min_length=1, max_length=512),
):
    oauth_state = await session_store.consume_oauth_state(state)
    if not oauth_state:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired OAuth state.")
    next_path, code_verifier = oauth_state

    async with httpx.AsyncClient(timeout=15.0) as client:
        token_response = await client.post(
            settings.openrouter_token_url,
            json={"code": code, "code_verifier": code_verifier, "code_challenge_method": "S256"},
        )
    if token_response.is_error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Provider authorization failed.")

    token_payload = token_response.json()
    provider_key = token_payload.get("key") or token_payload.get("api_key")
    if not isinstance(provider_key, str) or not provider_key:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Provider did not return a credential.")

    session_id, _ = await session_store.create_session(provider_key)
    redirect_response = RedirectResponse(url=f"{settings.web_app_url.rstrip('/')}{next_path}", status_code=303)
    redirect_response.set_cookie(
        key=settings.session_cookie_name,
        value=session_id,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    return redirect_response


@router.get("/session", response_model=AuthStatusResponse)
async def session_status(
    settings: Annotated[Settings, Depends(get_settings)],
    session_id: Annotated[str | None, Cookie(alias="adpp_session")] = None,
    session_store: SessionStore = Depends(get_session_store),
) -> AuthStatusResponse:
    session = await session_store.get_session(session_id)
    if not session:
        return AuthStatusResponse(authenticated=False)
    return AuthStatusResponse(
        authenticated=True,
        user=AuthenticatedUser(id=session.user_id, default_model=settings.default_model),
    )


@router.delete("/session", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    response: Response,
    session_store: Annotated[SessionStore, Depends(get_session_store)],
    settings: Annotated[Settings, Depends(get_settings)],
    session_id: Annotated[str | None, Cookie(alias="adpp_session")] = None,
) -> None:
    await session_store.delete_session(session_id)
    response.delete_cookie(settings.session_cookie_name, path="/")
