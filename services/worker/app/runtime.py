from collections.abc import Iterable

import polars as pl

from app.plans import (
    AggregateRows,
    CastColumns,
    Deduplicate,
    DeriveColumn,
    DropNulls,
    FillNulls,
    FilterClause,
    FilterRows,
    PlanOperation,
    RenameColumns,
    SelectColumns,
    SortRows,
    TransformationPlan,
)


class PlanValidationError(ValueError):
    """Raised when a typed plan cannot safely apply to a dataset schema."""


POLARS_TYPES: dict[str, pl.DataType] = {
    "string": pl.String,
    "integer": pl.Int64,
    "float": pl.Float64,
    "boolean": pl.Boolean,
    "date": pl.Date,
    "datetime": pl.Datetime,
}


def execute_plan(frame: pl.LazyFrame, plan: TransformationPlan) -> pl.LazyFrame:
    """Compile a validated plan to Polars expressions without evaluating arbitrary code."""

    result = frame
    for index, operation in enumerate(plan.operations, start=1):
        try:
            result = _apply_operation(result, operation)
        except (pl.ColumnNotFoundError, pl.DuplicateError, TypeError, ValueError) as error:
            raise PlanValidationError(f"Operation {index} ({operation.type}) cannot run: {error}") from error
    return result


def _apply_operation(frame: pl.LazyFrame, operation: PlanOperation) -> pl.LazyFrame:
    if isinstance(operation, SelectColumns):
        _require_columns(frame, operation.columns)
        return frame.select(operation.columns)

    if isinstance(operation, RenameColumns):
        _require_columns(frame, operation.mapping.keys())
        if len(set(operation.mapping.values())) != len(operation.mapping):
            raise PlanValidationError("Renamed columns must have unique names")
        return frame.rename(operation.mapping)

    if isinstance(operation, CastColumns):
        _require_columns(frame, operation.mapping.keys())
        expressions = [pl.col(column).cast(POLARS_TYPES[data_type], strict=operation.strict) for column, data_type in operation.mapping.items()]
        return frame.with_columns(expressions)

    if isinstance(operation, DropNulls):
        if operation.subset:
            _require_columns(frame, operation.subset)
        return frame.drop_nulls(operation.subset)

    if isinstance(operation, FillNulls):
        _require_columns(frame, operation.mapping.keys())
        return frame.with_columns(
            pl.col(column).fill_null(value).alias(column) for column, value in operation.mapping.items()
        )

    if isinstance(operation, Deduplicate):
        if operation.subset:
            _require_columns(frame, operation.subset)
        keep = None if operation.keep == "none" else operation.keep
        return frame.unique(subset=operation.subset, keep=keep, maintain_order=True)

    if isinstance(operation, SortRows):
        _require_columns(frame, operation.columns)
        if isinstance(operation.descending, list) and len(operation.descending) != len(operation.columns):
            raise PlanValidationError("Sort direction count must match the selected columns")
        return frame.sort(operation.columns, descending=operation.descending)

    if isinstance(operation, FilterRows):
        _require_columns(frame, (clause.column for clause in operation.clauses))
        expressions = [_filter_expression(clause) for clause in operation.clauses]
        predicate = pl.all_horizontal(expressions) if operation.combinator == "all" else pl.any_horizontal(expressions)
        return frame.filter(predicate)

    if isinstance(operation, DeriveColumn):
        _require_columns(frame, [operation.source_column])
        expression = pl.col(operation.source_column)
        transforms = {
            "lowercase": expression.cast(pl.String).str.to_lowercase(),
            "uppercase": expression.cast(pl.String).str.to_uppercase(),
            "trim": expression.cast(pl.String).str.strip_chars(),
            "length": expression.cast(pl.String).str.len_chars(),
            "year": expression.cast(pl.Date, strict=False).dt.year(),
            "month": expression.cast(pl.Date, strict=False).dt.month(),
            "day": expression.cast(pl.Date, strict=False).dt.day(),
        }
        return frame.with_columns(transforms[operation.transform].alias(operation.name))

    if isinstance(operation, AggregateRows):
        _require_columns(frame, [*operation.group_by, *(metric.column for metric in operation.metrics)])
        aggregations = []
        for metric in operation.metrics:
            expression = pl.col(metric.column)
            functions = {
                "count": expression.len(),
                "count_non_null": expression.count(),
                "sum": expression.sum(),
                "mean": expression.mean(),
                "min": expression.min(),
                "max": expression.max(),
                "median": expression.median(),
                "n_unique": expression.n_unique(),
            }
            aggregations.append(functions[metric.function].alias(metric.alias))
        return frame.group_by(operation.group_by).agg(aggregations)

    raise PlanValidationError(f"Unsupported operation: {operation.type}")


def _require_columns(frame: pl.LazyFrame, columns: Iterable[str]) -> None:
    available = set(frame.collect_schema().names())
    missing = sorted(set(columns) - available)
    if missing:
        raise PlanValidationError(f"Unknown columns: {', '.join(missing)}")


def _filter_expression(clause: FilterClause) -> pl.Expr:
    expression = pl.col(clause.column)
    operations = {
        "eq": lambda: expression == clause.value,
        "ne": lambda: expression != clause.value,
        "gt": lambda: expression > clause.value,
        "gte": lambda: expression >= clause.value,
        "lt": lambda: expression < clause.value,
        "lte": lambda: expression <= clause.value,
        "in": lambda: expression.is_in(clause.value),
        "not_in": lambda: ~expression.is_in(clause.value),
        "contains": lambda: expression.cast(pl.String).str.contains(str(clause.value), literal=True),
        "is_null": expression.is_null,
        "is_not_null": expression.is_not_null,
    }
    return operations[clause.operator]()
