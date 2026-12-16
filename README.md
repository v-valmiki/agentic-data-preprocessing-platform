# Numa

[![CI](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml)

**Combine messy lab files into one dataset you can check, without writing a script.**

[Open the app](https://numa.vineelvalmiki.com) · [Try the sample study](https://numa.vineelvalmiki.com/workspace?document=example&sample=1) (no account or upload needed) · [Workspace guide](docs/lab-studio.md)

![The Numa workspace after cleaning: A1C rises with average glucose at all three sample hospitals](docs/images/workspace.jpg)

## Why it exists

Labs export the same measurement with different headers, units and sample IDs. Combining those files usually means a one-off script that nobody else can review. Many AI tools write that script for you and run it, which makes the result no easier to trust.

Numa limits both people and models to a fixed set of operations. Each one is previewed, approved and recorded, and the source rows are never changed.

## The sample study

Three hospitals each measured average glucose and A1C for 28 people, then sent their files. Stacked as received, the table says the average A1C is −28%, which is impossible.

![The same study as received, with five problems listed and an average A1C of −28%](docs/images/workspace-before.jpg)

| Planted problem | What it does | Fix |
| --- | --- | --- |
| West reports glucose in mmol/L, the others in mg/dL | West disappears from the chart | Convert units |
| Some site names end in a space | Three hospitals become five | Trim whitespace |
| East sent five rows twice | Five people count double | Remove exact duplicates |
| North writes `-999` for no result | The average turns negative | Mark missing |
| West writes `NA` for no result | Two different codes for one meaning | Mark missing |

After five approved steps, 89 rows become 84 people and the average A1C is 7.5%. A model that never saw East then predicts its A1C results to within 0.3 points on average.

The data is synthetic and describes no real person. The problem is real: the [National COVID Cohort Collaborative](https://doi.org/10.1093/jamia/ocac054) had to harmonize lab units across 55 data partners, with units absent from many records. The values follow the [published relationship between A1C and average glucose](https://doi.org/10.2337/dc08-0545). The other problems are common spreadsheet problems added for the exercise, not findings from those papers. This is not medical guidance.

## What it does

- **Import** CSV, TSV, XLSX, JSON, JSONL and Parquet, several files at a time.
- **Combine** files by mapping headers, converting units such as mmol/L to mg/dL for glucose, and joining sample metadata. Unmatched and duplicate keys are reported before you commit.
- **Clean** with plain-English requests or exact controls. Every change is previewed and can be rolled back.
- **Analyze** with charts, a linear regression and random forest comparison on held-out groups, and bootstrap intervals.
- **Export** the data, or an audit file containing the sources and full history.

New here? Choose **Help** in the workspace for a one-minute tour.

The workspace runs in the browser and stores its data in IndexedDB.

## Design decisions

| Decision | Reason |
| --- | --- |
| The model proposes a typed operation, never code | Proposals can be validated, previewed and rejected |
| The optional remote planner sends the instruction and field names, not table rows | Measurements stay in the browser |
| Evaluation holds out whole groups, such as a hospital | Random row splits leak information between related samples |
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
