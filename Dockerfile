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

CMD ["python", "/api/start_production.py"]
