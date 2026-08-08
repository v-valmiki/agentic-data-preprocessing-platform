import os
from pathlib import Path

from celery import Celery
import polars as pl

from app.plans import TransformationPlan
from app.runtime import execute_plan

celery_app = Celery("agentic_data_worker", broker=os.environ["REDIS_URL"], backend=os.environ["REDIS_URL"])


@celery_app.task(name="run_parquet_plan")
def run_parquet_plan(source_path: str, output_path: str, plan_payload: dict[str, object]) -> dict[str, int]:
    """Run an approved plan. Artifact paths are supplied by the API's storage adapter."""

    source = Path(source_path)
    destination = Path(output_path)
    if source.suffix.lower() != ".parquet" or destination.suffix.lower() != ".parquet":
        raise ValueError("The worker only accepts normalized Parquet artifacts")

    plan = TransformationPlan.model_validate(plan_payload)
    output = execute_plan(pl.scan_parquet(source), plan)
    destination.parent.mkdir(parents=True, exist_ok=True)
    output.sink_parquet(destination)
    row_count = output.select(pl.len()).collect().item()
    return {"row_count": int(row_count)}
