# Architecture

The production architecture separates the web experience, control plane, and data plane so a browser deployment never handles long-running or large-file work.

```text
Next.js on Vercel
       |
       v
FastAPI control plane ---- PostgreSQL metadata
       |                         |
       +---- Redis sessions/jobs -+
       |
       +---- R2-compatible object storage
       |
       v
Python worker: Polars + DuckDB + typed ETL plans
```

## Design principles

- The language model proposes a typed transformation plan; it never writes executable Python for the runtime.
- Raw data is not sent to a model by default. The agent receives schema, profiling results, and redacted samples only after user consent.
- Files move directly between the browser, object storage, and worker through short-lived signed URLs.
- Every API read and mutation is scoped to the authenticated user.
- Work that may take longer than an HTTP request runs as a durable background job with cancellation and event history.

## Deployment boundary

Vercel hosts only the Next.js application. The FastAPI API and worker run in containers on a service that supports long-running jobs. PostgreSQL stores metadata, Redis stores short-lived sessions and queue state, and R2-compatible storage holds source and output artifacts.
