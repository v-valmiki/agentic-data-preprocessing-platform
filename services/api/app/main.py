from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from redis.asyncio import Redis

from app.api.routes import artifacts, auth, datasets, health, plans
from app.config import get_settings
from app.session_store import SessionStore
from app.storage import ArtifactStorage


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    app.state.redis = redis
    app.state.session_store = SessionStore(redis, settings)
    app.state.artifact_storage = ArtifactStorage(settings)
    try:
        yield
    finally:
        await redis.aclose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Agentic Data Preprocessing API",
        version="0.2.0",
        lifespan=lifespan,
        docs_url=f"{settings.api_prefix}/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        openapi_url=f"{settings.api_prefix}/openapi.json",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "X-Request-ID"],
    )
    app.include_router(health.router)
    app.include_router(artifacts.router, prefix=settings.api_prefix)
    app.include_router(auth.router, prefix=settings.api_prefix)
    app.include_router(datasets.router, prefix=settings.api_prefix)
    app.include_router(plans.router, prefix=settings.api_prefix)
    return app


app = create_app()
