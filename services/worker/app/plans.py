from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Scalar = str | int | float | bool | None


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: str


class SelectColumns(Operation):
    type: Literal["select"] = "select"
    columns: list[str] = Field(min_length=1)


class RenameColumns(Operation):
    type: Literal["rename"] = "rename"
    mapping: dict[str, str] = Field(min_length=1)


class CastColumns(Operation):
    type: Literal["cast"] = "cast"
    mapping: dict[str, Literal["string", "integer", "float", "boolean", "date", "datetime"]] = Field(
        min_length=1
    )
    strict: bool = False


class DropNulls(Operation):
    type: Literal["drop_nulls"] = "drop_nulls"
    subset: list[str] | None = None


class FillNulls(Operation):
    type: Literal["fill_nulls"] = "fill_nulls"
    mapping: dict[str, Scalar] = Field(min_length=1)


class Deduplicate(Operation):
    type: Literal["deduplicate"] = "deduplicate"
    subset: list[str] | None = None
    keep: Literal["first", "last", "none"] = "first"


class SortRows(Operation):
    type: Literal["sort"] = "sort"
    columns: list[str] = Field(min_length=1)
    descending: list[bool] | bool = False


class FilterClause(BaseModel):
    model_config = ConfigDict(extra="forbid")

    column: str
    operator: Literal[
        "eq",
        "ne",
        "gt",
        "gte",
        "lt",
        "lte",
        "in",
        "not_in",
        "contains",
        "is_null",
        "is_not_null",
    ]
    value: Scalar | list[Scalar] | None = None

    @model_validator(mode="after")
    def validate_operator_value(self) -> "FilterClause":
        no_value_operators = {"is_null", "is_not_null"}
        collection_operators = {"in", "not_in"}
        if self.operator in no_value_operators and self.value is not None:
            raise ValueError(f"{self.operator} does not accept a value")
        if self.operator in collection_operators and not isinstance(self.value, list):
            raise ValueError(f"{self.operator} requires a list value")
        return self


class FilterRows(Operation):
    type: Literal["filter"] = "filter"
    clauses: list[FilterClause] = Field(min_length=1)
    combinator: Literal["all", "any"] = "all"


class DeriveColumn(Operation):
    type: Literal["derive"] = "derive"
    name: str = Field(min_length=1)
    source_column: str
    transform: Literal["lowercase", "uppercase", "trim", "length", "year", "month", "day"]


class AggregateMetric(BaseModel):
    model_config = ConfigDict(extra="forbid")

    column: str
    function: Literal["count", "count_non_null", "sum", "mean", "min", "max", "median", "n_unique"]
    alias: str = Field(min_length=1)


class AggregateRows(Operation):
    type: Literal["aggregate"] = "aggregate"
    group_by: list[str] = Field(min_length=1)
    metrics: list[AggregateMetric] = Field(min_length=1)


PlanOperation = Annotated[
    SelectColumns
    | RenameColumns
    | CastColumns
    | DropNulls
    | FillNulls
    | Deduplicate
    | SortRows
    | FilterRows
    | DeriveColumn
    | AggregateRows,
    Field(discriminator="type"),
]


class TransformationPlan(BaseModel):
    """The only instruction shape accepted by the data runtime."""

    model_config = ConfigDict(extra="forbid")

    version: Literal[1] = 1
    name: str = Field(min_length=1, max_length=120)
    summary: str = Field(min_length=1, max_length=1_000)
    operations: list[PlanOperation] = Field(min_length=1, max_length=50)
    requires_confirmation: bool = False
