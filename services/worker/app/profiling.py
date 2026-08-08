from pydantic import BaseModel
import polars as pl


class ColumnProfile(BaseModel):
    name: str
    data_type: str
    null_count: int
    distinct_count: int


class DatasetProfile(BaseModel):
    row_count: int
    column_count: int
    columns: list[ColumnProfile]


def profile_dataset(frame: pl.LazyFrame) -> DatasetProfile:
    """Return metadata for planning without exposing records to a model by default."""

    schema = frame.collect_schema()
    column_names = schema.names()
    if not column_names:
        return DatasetProfile(row_count=0, column_count=0, columns=[])

    aggregates = [pl.len().alias("__row_count")]
    for name in column_names:
        aggregates.extend(
            [
                pl.col(name).null_count().alias(f"{name}__null_count"),
                pl.col(name).n_unique().alias(f"{name}__distinct_count"),
            ]
        )
    result = frame.select(aggregates).collect().row(0, named=True)
    return DatasetProfile(
        row_count=int(result["__row_count"]),
        column_count=len(column_names),
        columns=[
            ColumnProfile(
                name=name,
                data_type=str(schema[name]),
                null_count=int(result[f"{name}__null_count"]),
                distinct_count=int(result[f"{name}__distinct_count"]),
            )
            for name in column_names
        ],
    )
