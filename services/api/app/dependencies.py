from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Request, status

from app.config import Settings, get_settings
from app.session_store import SessionRecord, SessionStore


def get_session_store(request: Request) -> SessionStore:
    return request.app.state.session_store


async def get_current_session(
    session_store: Annotated[SessionStore, Depends(get_session_store)],
    settings: Annotated[Settings, Depends(get_settings)],
    session_id: Annotated[str | None, Cookie(alias="adpp_session")] = None,
) -> SessionRecord:
    session = await session_store.get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication is required.",
        )
    return session


CurrentSession = Annotated[SessionRecord, Depends(get_current_session)]
