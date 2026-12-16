# Numa

[![CI](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/v-valmiki/agentic-data-preprocessing-platform/actions/workflows/ci.yml)

**Tell an agent what you need from your messy lab files. It plans the cleaning, waits for your approval, then charts and tests the result.**

[Open the app](https://numa.vineelvalmiki.com) · [Try the sample study](https://numa.vineelvalmiki.com/workspace?document=example&sample=1) (no account or upload needed) · [Workspace guide](docs/lab-studio.md)

![Numa after one request: the agent’s steps, the approved plan and a chart of A1C against glucose](docs/images/workspace.jpg)

## Why it exists

Labs export the same measurement with different headers, units and sample IDs. Combining those files usually means a one-off script that nobody else can review. Many AI tools write that script for you and run it, which makes the result no easier to trust.

Numa limits both people and models to a fixed set of operations. Each one is previewed, approved and recorded, and the source rows are never changed.

## The agent

Ask for something like “Clean this up, then show me how A1C relates to glucose.” Numa looks at the table, finds the problems, proposes one ordered plan and stops. You approve all or part of it. It then checks its own work and draws the chart.

```mermaid
flowchart LR
    ask([Your request]) --> think[Think<br/>choose the next step]
    think -->|needs a fact, chart or test| act[Act<br/>use a tool on the table]
    act --> think
    think -->|wants to change data| review[Review<br/>wait for your approval]
    review --> think
    think --> answer([Answer])
```

| Part | What it does here |
| --- | --- |
| **LangGraph** | Runs the loop above in the browser, next to the data. It pauses for approval and can resume after a reload. |
| **LangChain** | Gives the model nine tools and streams its replies through one server route, so the key never reaches the browser. |
| **Langfuse** | Records one trace per request with timings, tool names and token counts. Recording content is off by default. |

The **Trace** tab shows every step of every request: what went in, what came out and how long it took.

![The Trace tab, with the think, act and review steps of one request](docs/images/trace.jpg)

### Choose a model

| Option | Who pays | How |
| --- | --- | --- |
| OpenRouter sign-in | The visitor, or nobody with free models | One click in the message box. No API key to copy. |
| Pasted API key | The visitor | OpenAI, Claude, Gemini, Groq or OpenRouter |
| Shared model | The site owner | Set on the server. A free OpenRouter model works. |
| Built-in rules | Nobody | Always available |

A visitor's key is saved only in their browser, for the current tab unless they choose to keep it. It passes through Numa's server with each request and isn't stored, logged or traced there. Free models may keep what they receive and train on it, so Numa warns against sending private data.

**Without a model**, the same loop, tools, approvals and trace run on built-in rules. They understand common requests such as “compare A1C by site”, and nothing leaves the browser. The message box always shows which one is planning.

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
- **Clean** by asking, or with exact controls: fix units, missing codes, spaces and repeats, calculate new columns, rename, replace and filter. Every change is previewed and can be rolled back.
- **Analyze** with charts, a linear regression and random forest comparison on held-out groups, and bootstrap intervals.
- **Export** the data, or an audit file containing the sources and full history.

New here? Choose **Help** in the workspace for a one-minute tour.

The workspace runs in the browser and stores its data in IndexedDB.

## Design decisions

| Decision | Reason |
| --- | --- |
| The model proposes a typed operation, never code | Proposals can be validated, previewed and rejected |
| Tools run in the browser. The model receives messages, column names, summaries and a few example rows | The full table never leaves the browser |
| A plan that doesn’t fit the table goes back to the model before you see it | You only review steps that can run |
| Evaluation holds out whole groups, such as a hospital | Random row splits leak information between related samples |
| Unit conversions need confirmation | A matching name doesn't prove a matching measurement |

## Run it locally

Requires Node 22+ and pnpm 10.14.0.

```bash
pnpm install --frozen-lockfile
pnpm --filter web dev
```

You can connect your own model from the message box without any setup. To share one with every visitor, copy `apps/web/.env.example` to `apps/web/.env.local` and set `OPENAI_API_KEY` and `NUMA_AGENT_PUBLIC=true`. Any server that follows the OpenAI API works through `OPENAI_BASE_URL`, including a local one such as LM Studio.

`NUMA_AGENT_PUBLIC` lets every visitor use that key. If it can spend money, set a hard spending limit with the provider first. The example file shows a free setup.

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
- The agent has been tested with a small local model, Gemma 4 E4B. Visitor keys were tested against stand-ins for OpenAI, Claude and OpenRouter. Visitor sign-in and keys haven't been tested with real accounts. The shared free model and Langfuse have.
- The request limit applies per server instance, so it doesn't replace a spending limit.

## License

[MIT](LICENSE)
