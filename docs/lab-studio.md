# Numa lab workspace

## Product plan and research

The acceptance task is to bring together measurements from three sites, resolve differing headers and units, enrich the resulting table with sample metadata, inspect a trend, compare a model against a baseline and export evidence someone else can verify.

| Research finding | Design decision | Failure test |
| --- | --- | --- |
| [NIST's LIMS roadmap](https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.2216.pdf) describes ingestion, reformatting, sample tracking, instrument settings and provenance as related problems. | Treat each file and worksheet as a named source. Retain raw values and row references. Separate stacking repeated measurements from joining metadata. | Two sample rows with the same ID must survive a metadata join. Reject ambiguous lookup keys. |
| [Data Carpentry on dates](https://lessons.datacarpentry.org/R-ecology-lesson/instructor/02-starting-with-data.html) illustrates inconsistent representations, conversion and missing dates. | Preserve text identifiers and ambiguous dates. Preview conversion effects. Keep nulls distinct from zeros, censored values and outliers. | Leading zeros, blank fields and codes such as <0.1 survive ingestion. |
| [NIH repository guidance](https://www.niddk.nih.gov/-/media/Files/Research-Funding/Data-Management-and-Sharing/RepositoryMetaDataStandardsExamples.pdf) emphasizes portable file formats and metadata for each data type. [Allotrope](https://purl.allotrope.org/ontologies/manifest) defines schemas for specific instrument data. | Start with portable tables. Require validated instrument-specific readers for proprietary binary files and nested vendor data. Export provenance alongside results. | Reject structures that cannot be represented without losing relationships. |
| [Scikit-learn's validation guide](https://scikit-learn.org/stable/modules/cross_validation.html) explains dependence within groups. [Its leakage guide](https://scikit-learn.org/stable/common_pitfalls.html) distinguishes training from testing. | Hold out entire labs or sample groups and report baseline error. Avoid interpreting association as causation. | A group never occurs on both sides of a split. No evaluation when evidence is insufficient. |

The sample study applies these findings to one documented case. [Bradwell et al. (2022)](https://doi.org/10.1093/jamia/ocac054) harmonized lab units across 55 data partners in the National COVID Cohort Collaborative. Sites submitted the same measurement in different units, and many records had no unit. [Nathan et al. (2008)](https://doi.org/10.2337/dc08-0545) give the relationship used to generate the values: average glucose in mg/dL = 28.7 × A1C − 46.7.

## Order of implementation

1. Establish local, browser-scoped documents in the Next.js workspace. Provide a realistic synthetic example with repeated measurements, inconsistent headers and distinct lab effects. Keep the existing hosted service isolated for migration.
2. Stage multiple inputs. Let analysts rename fields, check the inferred mapping and explicitly rescale compatible measurements. Show unmatched keys, collisions and final row counts before committing the batch. Version every decision.
3. Provide guided operations with a preview, approval, history, restore and export. Keep the underlying original immutable. Let natural-language requests select the same bounded operations. Route optional remote planning through a server-owned model credential.
4. Recommend a plot based on the selected variables, with manual overrides. Compute summaries from the plotted data. Label missing observations and uncertainty. Add interactive comparisons, local regression and a seeded simulation. Export reusable data and model evidence.
5. Before shared lab deployment, verify account migration, database isolation, private artifact handling, worker capacity, quotas and restart recovery against staging. Expand formats only with reference files and expected outputs from the relevant labs.


## What works in this build

### Take the tour

Choose **Help** in the workspace or on the dashboard. Ten short steps point at each part of the screen. Use the buttons or the arrow keys, and press Escape to leave. Numa offers the tour once to new visitors and you can replay it at any time.

| View | What it's for |
| --- | --- |
| Chart | See how columns relate |
| Table | Read and search every row |
| Check | See what each column holds and where results are missing |
| Predict | Test whether one column can predict another |
| Estimate | See how far an average could be off |
| History | Go back to an earlier version |
| Trace | See every step the agent took |

### Clean the sample study

Three hospitals each measured average glucose and A1C for 28 synthetic participants. The question is whether an A1C result means the same average glucose at every site. The files can't answer it as received.

1. Choose **Try sample data** on the homepage, or **Three hospitals** on the dashboard. The practice study lists five problems. The table has 89 rows for 84 people, and the average A1C is −28%.
2. Select **Ask Numa to fix this**. Numa proposes five steps in order and shows the rows each one affects. Clear any you don't want, then apply the rest. To go one at a time, use **Review fix** instead. The order matters: stray spaces hide the repeated rows until they are trimmed.
3. Check the result: 84 rows, three sites, an average A1C of 7.5% and seven results that are truly missing. Leave those blank. Filling them would invent readings.
4. Select **Test it**, then **Predict** with rows grouped by Site. It trains on North and West, then predicts East.
5. Open **History** to restore any earlier version. Edited copies remain under **Workflows** in this browser.

**Examples** also offers the cleaned study and each hospital's own file. **Practice joining files** starts from the three raw tables, so you can convert West's glucose during import instead. The three source names illustrate formats, and the tables are generated in memory. Test actual files through **New workflow**.

| Task | How to use it | Boundaries |
| --- | --- | --- |
| Import measurements | Select multiple CSV, TSV, delimited TXT, XLSX, flat JSON arrays, JSONL, NDJSON or Parquet files. Open “My files have extra lines above the column names” to skip introductory rows. Review each worksheet. | UTF-8 text. CSV supports comma, tab, semicolon and pipe. Excel reads visible populated sheets and cached formula results. Keep the original file, including metadata, formatting, hidden sheets and formula definitions. No native proprietary binary, image, XML, old XLS or arbitrary nested format support. |
| Stack tables | Map synonymous headers to one name. Review suggested proportional conversions for matching names with units in brackets or parentheses. Confirm before adding the batch. | Supported families include force, pressure, length, time, mass and glucose concentration. Converting mmol/L to mg/dL depends on the substance, so it works only for columns that name glucose. Unit symbols are case-sensitive. Do not assume a shared name implies the same calibration, test conditions or measurement protocol. Offset conversions and units stored per row require separate preparation. |
| Join metadata | Choose Add files, supply one metadata table and choose Match. Pick the shared ID. Check unmatched and unused counts. | Exact text matches. Keeps all left records, requires a unique nonempty right ID. Repeated metadata joins need a future lineage extension. Keep leading zeros as text, especially in Excel. |
| Clean | Select **Ask Numa** and say what you want. Try “Clean this up, then compare A1C by site” on the sample study. Choose “Or do one cleaning step by hand” for exact controls. | A zero is rarely interchangeable with a missing reading. Reasons for missingness, detection limits and genuine replicates need human judgment. Deduplication can remove real repeat observations. All changes require approval. |
| Chart | Choose the columns and how to color them. Compare dots, a line over time, the average per group and the spread of values. Download the plot as SVG. | The automatic chart is a heuristic using field types. Pooled and within-group correlations describe linear association. Averages can conceal uneven sample counts. A line connects sorted values and cannot establish causal effects. |
| Predict | Choose one numeric column to use and one to predict. Compare linear regression and random forest using the same grouping field. Export predictions and results. | Last 20% of distinct groups by first occurrence, rounded up, form a single holdout. With no group, split rows in input order. Missing or invalid pairs and missing group labels are excluded. Maximum 5,000 training rows for the forest. These are exploratory comparisons. |
| Estimate | Choose the column to average and how to group rows. Run 1,000 seeded bootstrap draws and export the values. | The percentile interval describes uncertainty in a mean under the selected sampling assumptions. It is not a physical simulator. Three example sites are too few for reliable inference. |
| Download | CSV, TSV, XLSX, JSON, Parquet or full audit JSON. Exported tables include the source name and record ordinal. | Tabular values are kept as text for fidelity. Parquet exports use string columns. CSV and TSV guard formula-like strings. An audit includes source tables and history and should be handled as sensitive. Audit JSON is an inspection artifact, not a restorable backup. |
| Save and restore | Name a document, reopen from the folder, restore an older table version, or duplicate the workflow. | IndexedDB in the current browser profile. No remote synchronization. Chart controls and model outputs are ephemeral. Export analytical results before switching views. |

### Local accounts

The hosted UI uses browser-local usernames. Each account has its own IndexedDB database of encrypted workflow records. A password-derived key unlocks them for this tab for up to eight hours. Sign out in each open tab when done. Favorites use document IDs in browser storage. Guest workflows remain unencrypted and accessible to anyone using the same browser profile, including records from the earlier release.

Clearing site data removes profiles and documents. There is no password recovery or cross-device sync. This is not a server-side identity service or an authorization boundary for hosted data. The standalone offline build opens the studio directly.

### Run and operate

Use Node 22 or later and the root package manager version. From a clean checkout run `pnpm install --frozen-lockfile`, `pnpm --filter web test` and `pnpm --filter web dev`. The new workspace needs no service account. Run type checking, lint and a production build before release. The legacy OpenRouter interface is preserved at /legacy, using the existing control plane. No legacy account or dataset migration has run.

The standalone Numa-Lab.html artifact is a local build with embedded dependencies. Open in a modern browser. Its storage may be isolated by file path and browser policy. It runs without remote AI. Never treat the browser as an archival store or access control boundary.

Local limits apply before hosting. Select up to 16 files totaling 12 MB per batch. The combined table is limited to 30,000 rows and 500,000 cells. A single source supports 120 fields. XLSX and Parquet have additional expansion checks. Large version histories can consume browser quota. This release assumes trusted, non-sensitive inputs in a private browser profile. Avoid simultaneous edits from multiple tabs.

### How the agent works

Each request runs a LangGraph loop in the browser with three nodes.

| Node | What happens |
| --- | --- |
| Think | The planner picks the next tool, or answers. The planner is a model when one is connected, and built-in rules otherwise. |
| Act | The tool runs against the table in the browser: look at the table, find problems, get rows, summarize, chart, test a prediction or estimate an average. |
| Review | The graph pauses for a person. Proposed changes need approval and questions need an answer. The pause survives a reload. |

A plan that doesn't fit the table goes back to the planner, up to twice per request, before anyone sees it. A request can't change the table without approval. Approved steps become versions in **History**.

### Connect a model

Select the model name under the message box. **Sign in with OpenRouter** connects an OpenRouter account and starts on its free models. **Or paste an API key** accepts OpenAI, Claude, Gemini, Groq and OpenRouter keys, checks the key and lists its models.

The key is saved only in that browser, for the current tab unless you choose **Remember it on this device**. Signing out of Numa removes it. Each request passes the key through Numa's server to a fixed provider address. The server doesn't store, log or trace it.

Claude doesn't allow other apps to use a Claude subscription login, and ChatGPT sign-in for hosted sites is limited to selected partners. Both need an API key instead.

### Share a model with visitors

Configure the web environment from `apps/web/.env.example`. Without `OPENAI_API_KEY` there is no shared model, and the agent uses built-in rules until a visitor connects their own.

For a setup that can't cost anything, use an OpenRouter account with no credit and set `OPENAI_BASE_URL=https://openrouter.ai/api/v1` and `NUMA_MODEL=openrouter/free`. OpenRouter allows 50 free model requests a day, or 1,000 once the account has bought $10 of credit. One request to Numa uses about two to eight. When the limit runs out, Numa says so and offers a visitor's own model or built-in rules.

| Setting | Effect |
| --- | --- |
| `OPENAI_API_KEY` | The server's model credential. It is never sent to the browser. |
| `NUMA_MODEL` | Model name. It must support tool calls. |
| `OPENAI_BASE_URL` | Another server that follows the OpenAI API, such as a local one. |
| `NUMA_AGENT_PUBLIC=true` | Lets every visitor use the model. Set a hard spending limit with the provider first. |
| `NUMA_AI_USER_IDS` with the Supabase settings | Limits the model to approved accounts. Enable email links and Google in Supabase, and configure authorized redirects. |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` | Sends one trace per request: timings, tool names and token counts. |
| `LANGFUSE_CAPTURE_CONTENT=true` | Also records messages and tool results, which can include cell values. |

With a model connected, the server receives your messages, column names, summaries and a few example rows. The full table stays in the browser. Column names and cell values are treated as untrusted data, and every change still needs approval.

The agent has been tested end to end with a small local model, Gemma 4 E4B, and a stand-in for the Langfuse collector. Visitor keys were tested against stand-ins for OpenAI, Claude and OpenRouter. Visitor sign-in and keys haven't been tested with real accounts, and neither has Supabase sign-in. The shared free model and Langfuse run in production. The request limit is per server instance. Supabase sign-in authorizes the model only and is independent of local profiles.

## Next delivery milestones

### A. Validate real laboratory inputs

Collect anonymized reference exports from at least three participating materials or analytical testing labs. For each, document the instrument, software version, encoding, locale, header convention, record grain, sample key, test conditions, units and known exceptions. Ask the analyst for a trusted reference table and expected aggregate results. Record explicit permission and retention terms before using customer data for testing.

Prioritize new readers by recurring export volume and manual correction time. Start with locale-specific decimal and date handling, wide-to-long reshaping, multi-block sheets, unit columns, qualified readings and a sidecar metadata table. For each reader, require original byte hashes, parser version, source location and a report of rejected records. Never silently combine non-equivalent measurements. Gate vendor adapters on fixtures and documented semantics.

### B. Move shared work into the existing service architecture

1. Verify production topology, backup and recovery. Reconcile the combined container startup with the separate-worker design. Create additive migrations for identities, workspaces, memberships, sources, source revisions, mapping decisions, plan revisions, approvals, artifacts, runs and events.
2. Link legacy users through authenticated proof of control. Keep unresolved records private. Backfill an immutable source version for each verified upload. Compare per-owner counts and checksums before retiring old identity paths.
3. Send larger files to private object storage with checksummed multipart uploads. Dispatch profiling with a transactional outbox. Normalize in isolated workers, reconcile stuck jobs and page actual rows to the grid. Test cancellation, retry and quota exhaustion.
4. Compile browser recipes to the worker's typed operation contract. Reconcile exact duplicate semantics, null versus empty text and stable order. Add golden fixtures so local and hosted results agree. Bind approvals to input hashes, recipe and engine versions. Repeated approval requests must publish once.
5. Add resumable LangGraph checkpoints for clarification, preview and approval. Keep ownership and revision validation in the API. Each checkpoint references a version and job ID. Add deletion and expiry rules for traces, files, drafts and checkpoints.

### C. Extend analysis and explanations

Add robust summaries, box plots with individual measurements, confidence bands, residual plots and faceting by lab. Show unit, sample count and omitted records on every view. Generate a short fact table locally. Let the assistant verbalize only computed facts linked to their source rows. Block unsupported claims about causes. Compare results pooled and by laboratory.

Add multivariable scikit-learn pipelines, grouped cross-validation, chronological backtesting, a held-out external lab and fit-on-training-only preprocessing. Save split membership, feature definitions, seeds, transforms and scoring metrics. Add scenario simulation only when the underlying assumptions, parameters, units and reference outputs have been agreed with domain experts. Keep fitted predictions separate from measured observations.

### D. Release gates

- Each supported fixture yields the expected row count, key matches, units, missing markers and summary statistics. Unknown schemas fail with a usable recovery path.
- A reviewer can reconstruct one plotted value from the original source and every approved transformation. Restoring an older version preserves lineage.
- At least four of five pilot analysts complete the reference import, review a merge and export the correct result without assistance. Track time to first useful table and number of corrections.
- Evaluate the cloud planner on 40 synthetic cases across clear requests, ambiguity and unsupported operations. Measure valid execution, correct clarifications, cost and latency. Block releases that execute unapproved actions or leak marker strings into telemetry.
- Test cross-account access, stale approval, concurrent edits, failed publication, expired downloads and worker restart. Roll out by cohort with independent switches for ingestion, cloud planning and monitoring. Preserve read access and exports if new writes are paused.
