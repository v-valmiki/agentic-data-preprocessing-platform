FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends redis-server \
    && rm -rf /var/lib/apt/lists/*

COPY services/api /api
COPY services/worker /worker
RUN pip install --upgrade pip \
    && pip install /api /worker

WORKDIR /api
EXPOSE 8000

CMD ["sh", "-c", "redis-server --daemonize yes --save '' --appendonly no --bind 127.0.0.1 && (cd /worker && celery -A app.tasks worker --loglevel=INFO) & alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
