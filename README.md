# Numa

[![CI](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml)

**Combine messy lab files into one dataset you can check, without writing a script.**

[Open the app](https://numa.vineelvalmiki.com) · [Try the sample study](https://numa.vineelvalmiki.com/workspace?document=example&sample=1) (no account or upload needed) · [Workspace guide](docs/lab-studio.md)

![The Numa workspace showing strength against load for three synthetic labs](docs/images/workspace.jpg)

## Why it exists

Labs export the same measurement with different headers, units and sample IDs. Combining those files usually means a one-off script that nobody else can review. Many AI tools write that script for you and run it, which makes the result no easier to trust.

Numa limits both people and models to a fixed set of operations. Each one is previewed, approved and recorded, and the source rows are never changed.

## What it does

- **Import** CSV, TSV, XLSX, JSON, JSONL and Parquet, several files at a time.
- **Combine** files by mapping headers, converting units such as N to kN, and joining sample metadata. Unmatched and duplicate keys are reported before you commit.
- **Clean** with plain-English requests or exact controls. Every change is previewed and can be rolled back.
- **Analyze** with charts, a linear regression and random forest comparison on held-out groups, and bootstrap intervals.
- **Export** the data, or an audit file containing the sources and full history.

The workspace runs in the browser and stores its data in IndexedDB.

## Design decisions

| Decision | Reason |
| --- | --- |
| The model proposes a typed operation, never code | Proposals can be validated, previewed and rejected |
| The optional remote planner sends the instruction and field names, not table rows | Measurements stay in the browser |
| Evaluation holds out whole groups, such as a lab | Random row splits leak information between related samples |
| Unit conversions need confirmation | A matching name doesn't prove a matching measurement |

## Run it locally

Requires Node 22+ and pnpm 10.14.0.

```bash
pnpm install --frozen-lockfile
pnpm --filter web dev
```

Run the tests with `pnpm --filter web test`. CI also type-checks, lints and builds the web app, and tests both Python services.

## Repository layout

```text
apps/web/          Next.js app: the current Numa workspace
services/api/      FastAPI control plane for the hosted pipeline
services/worker/   Polars and DuckDB worker that runs typed plans
docs/              Workspace guide, architecture, deployment, roadmap
frontend/ backend/ The original MVP, kept for reference
```

The hosted pipeline is an earlier architecture, still reachable under `/legacy`. See the [architecture notes](docs/architecture.md) and [deployment guide](docs/deployment.md).

## Status and limits

Numa is under active development. Use it with non-sensitive data and keep your original files.

- A batch can hold up to 16 files and 12 MB. A combined table can hold up to 30,000 rows.
- Work is saved in one browser profile and doesn't sync between devices.
- The remote planner hasn't been verified against live credentials. The local command parser needs no account.

## License

[MIT](LICENSE)
