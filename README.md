# Agentic Data Preprocessing Platform

Turn an ambiguous data-cleaning request into a reviewable, reproducible preprocessing pipeline. The platform profiles a dataset, asks for missing intent, proposes a typed plan, shows a preview, and runs the approved transformation without exposing a user's model credentials to the browser or storing them permanently.

## The problem

Preparing real-world data is repetitive, error-prone work. Analysts often inherit inconsistent CSVs, spreadsheets, JSON exports, database tables, and object-storage files, then translate a loosely defined request into brittle one-off scripts. Existing AI demos frequently solve this by asking a model to generate Python and executing it against the data. That is not a trustworthy production boundary.

This project is an agent-assisted ETL control plane for small teams and individual practitioners who need faster preprocessing without giving up data awareness, reviewability, or control.

## What it does

- Ingests files first, with SQL and S3-compatible sources planned for the public beta.
- Profiles schema, missingness, distributions, and data-quality signals before a transformation is proposed.
- Converts natural-language instructions into a typed ETL plan rather than executable model-generated code.
- Requests clarification when an instruction or data condition is ambiguous.
- Previews transformations and requires approval for risky actions before a background worker processes the full dataset.
- Preserves run history, validation results, and export artifacts with time-limited retention.

## Security model

Users authenticate with OpenRouter OAuth. The authorization exchange happens server-side and the resulting provider credential is encrypted in a short-lived server-side session; it is never placed in local storage or saved as a permanent application credential. Model requests use metadata and redacted samples by default, not full datasets.

The platform does **not** use a visitor's ChatGPT, Claude, or Grok subscription as an API credential. Those products bill API usage separately. OpenRouter provides a supported authorization path that can let users select from compatible providers with their own account and budget.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Web | Next.js + TypeScript on Vercel | Authenticated workspace, uploads, previews, run status |
| API | FastAPI + Python 3.13 | Auth, metadata, signed URLs, plan orchestration |
| Worker | Polars + DuckDB | Safe, typed transformations and profiling |
| Metadata | PostgreSQL | Users, datasets, plans, runs, clarifications |
| Artifacts | S3-compatible object storage | Source files, Parquet artifacts, exports |
| Coordination | Redis/Valkey | Expiring sessions, jobs, progress, rate limits |

See [the architecture notes](docs/architecture.md) for the deployment boundary and operating principles.

## Repository layout

```text
apps/web/          Next.js workspace
services/api/      FastAPI control plane
services/worker/   Background ETL runtime
packages/contracts Shared API contracts
docs/              Architecture and contributor documentation
legacy/            Archived MVP during the migration
```

## Development status

The initial MVP is preserved in this repository history. The current branch is being rebuilt in incremental commits toward a deployable public beta. It is not yet suitable for production data.

## License

MIT. See [LICENSE](LICENSE).

## Deployment

See [deployment](docs/deployment.md) for the Vercel, API, worker, database, Redis, and R2 setup.
