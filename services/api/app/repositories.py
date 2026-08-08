from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User


async def get_or_create_user(session: AsyncSession, provider_subject: str) -> User:
    existing = await session.scalar(select(User).where(User.provider_subject == provider_subject))
    if existing:
        return existing
    user = User(provider_subject=provider_subject)
    session.add(user)
    await session.flush()
    return user
