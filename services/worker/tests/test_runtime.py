import polars as pl
import pytest

from app.plans import TransformationPlan
from app.runtime import PlanValidationError, execute_plan


def test_runtime_applies_typed_operations_without_code_execution() -> None:
    frame = pl.DataFrame(
        {
            "Customer Name": [" Ada ", "Ada", "Grace"],
            "amount": [10, None, 25],
            "status": ["active", "inactive", "active"],
        }
    ).lazy()
    plan = TransformationPlan.model_validate(
        {
            "name": "Clean active customers",
            "summary": "Normalize customer names and keep active records.",
            "operations": [
                {"type": "derive", "name": "customer_name", "source_column": "Customer Name", "transform": "trim"},
                {"type": "filter", "clauses": [{"column": "status", "operator": "eq", "value": "active"}]},
                {"type": "fill_nulls", "mapping": {"amount": 0}},
                {"type": "select", "columns": ["customer_name", "amount"]},
            ],
        }
    )

    result = execute_plan(frame, plan).collect()

    assert result.to_dicts() == [{"customer_name": "Ada", "amount": 10}, {"customer_name": "Grace", "amount": 25}]


def test_runtime_rejects_unknown_columns() -> None:
    plan = TransformationPlan.model_validate(
        {
            "name": "Invalid plan",
            "summary": "Should be rejected.",
            "operations": [{"type": "select", "columns": ["missing"]}],
        }
    )

    with pytest.raises(PlanValidationError, match="Unknown columns"):
        execute_plan(pl.DataFrame({"present": [1]}).lazy(), plan)
