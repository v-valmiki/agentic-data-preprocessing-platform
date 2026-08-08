FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN addgroup --system app && adduser --system --ingroup app app

COPY pyproject.toml ./
RUN pip install --upgrade pip && pip install .

COPY app ./app

USER app

CMD ["celery", "-A", "app.tasks", "worker", "--loglevel=INFO"]
