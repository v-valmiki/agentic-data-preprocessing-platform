"use client";
import { useEffect, useState } from "react";
import {
  ChartNoAxesCombined,
  Table2,
  FolderOpen,
  Download,
  History,
  Sparkles,
  Sun,
  Moon,
  Plus,
  FlaskConical,
  Layers3,
  SlidersHorizontal,
  Activity,
  FileSpreadsheet,
  Check,
  Trash2,
} from "lucide-react";
import {
  columns,
  fmt,
  keys,
  origin,
  type Row,
  type Book,
  type Step,
} from "@/lib/lab";
import { cleanDemo, demo, sites } from "@/lib/sample";
import { CaseFile } from "./case-file";
import { errorMessage } from "@/lib/statistics";
import { exportBook, recent, persist, saved } from "@/lib/files";
import { logout, type Account } from "@/lib/accounts";
import { LogOut } from "lucide-react";
import { Analysis, defaults, Select } from "./analysis";
import { Importer } from "./importer";
import { Assistant } from "./assistant";
const tabs = [
  ["Explore", ChartNoAxesCombined],
  ["Data", Table2],
  ["Quality", Activity],
  ["Model", SlidersHorizontal],
  ["Simulation", FlaskConical],
  ["History", History],
] as const;
type Doc = Book & { pending?: Step | null };
const sample = demo();
const timestamp = () => new Date().getTime();
function Table({ rows }: { rows: Row[] }) {
  const fields = keys(rows);
  const [term, search] = useState(""),
    [page, move] = useState(0),
    [filter, select] = useState("");
  const visible = rows.filter(
    (r) =>
      (!filter || r[origin] === filter) &&
      (!term ||
        Object.values(r).some((v) =>
          v.toLowerCase().includes(term.toLowerCase()),
        )),
  );
  return (
    <article>
      <div className="controls">
        <input
          aria-label="Find records"
          placeholder="Search all fields"
          value={term}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
        <Select
          label="View source"
          list={Array.from(new Set(rows.map((r) => r[origin])))}
          value={filter}
          empty="All files"
          onChange={(s) => {
            select(s);
            move(0);
          }}
        />
        <small>{visible.length} records · View only</small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>#</th>
              {fields.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(page * 50, page * 50 + 50).map((r, i) => (
              <tr key={i}>
                <td>{page * 50 + i + 1}</td>
                {fields.map((c) => (
                  <td key={c} title={r[c]}>
                    {r[c] || <small>—</small>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex pages">
        <button disabled={!page} onClick={() => move(page - 1)}>
          Previous
        </button>
        {page + 1} / {Math.ceil(visible.length / 50) || 1}
        <button
          disabled={(page + 1) * 50 >= visible.length}
          onClick={() => move(page + 1)}
        >
          Next
        </button>
      </div>
    </article>
  );
}
export default function Studio({ account }: { account?: Account }) {
  const [book, setBook] = useState<Doc>(sample),
    [books, library] = useState<Doc[]>([]),
    [tab, show] = useState("Explore"),
    [modal, open] = useState(""),
    [light, theme] = useState(false),
    [assistant, chat] = useState(true),
    [error, fail] = useState(""),
    [status, report] = useState("Synthetic example"),
    [config, set] = useState(() => defaults(sample.versions[0].rows)),
    [query, search] = useState("");
  const current = book.versions.at(-1)!,
    rows = current.rows,
    profile = columns(rows),
    blanks = profile.reduce((s, c) => s + c.blank, 0);
  function load(b: Doc) {
    setBook(b);
    set(defaults(b.versions.at(-1)!.rows));
    show("Explore");
    open("");
    fail("");
    report(b.updated ? "Saved locally" : "Synthetic example");
    window.history.replaceState(
      null,
      "",
      "?document=" + encodeURIComponent(b.id),
    );
  }
  useEffect(() => {
    // Read the address first, because load() rewrites it.
    const params = new URLSearchParams(location.search);
    recent(account)
      .then((list) => {
        library(list);
        const id = params.get("document");
        const b = list.find((d) => d.id === id);
        if (b) load(b);
        else if (id === "example-clean") load(cleanDemo());
        else if (id?.startsWith("example-")) {
          const index = sites.indexOf(id.slice(8));
          if (index >= 0) load(demo(index));
        } else if (id && id !== "example" && account) {
          location.replace("/dashboard");
          return;
        }
        if (params.has("new")) open("new");
        if (params.has("practice")) open("practice");
        const view = params.get("view");
        if (view && tabs.some(([t]) => t === view)) show(view);
        chat(window.innerWidth > 840);
        theme(localStorage.getItem("numa-theme") === "light");
      })
      .catch(() =>
        fail("Local storage unavailable. Export your data before leaving."),
      );
  }, [account]);
  function update(b: Doc) {
    // Each experiment gets its own saved document on first edit.
    const next = {
      ...b,
      id: b.updated ? b.id : crypto.randomUUID(),
      updated: timestamp(),
    };
    setBook(next);
    report("Saving…");
    window.history.replaceState(
      null,
      "",
      "?document=" + encodeURIComponent(next.id),
    );
    persist(next, false, account)
      .then(() => {
        library((prev) => [next, ...prev.filter((d) => d.id !== next.id)]);
        report("Saved locally");
      })
      .catch(() => {
        report("Unsaved");
        fail("Autosave failed. Export this document before closing.");
      });
  }
  function revision(title: string, next: Row[], recipe: unknown, base = book) {
    update({
      ...base,
      pending: null,
      versions: [
        ...base.versions,
        { title, rows: next, recipe, at: timestamp() },
      ],
    });
    set(defaults(next));
    open("");
    show(base.study ? "Explore" : "Data");
  }
  function navigate(t: string) {
    if (t === "Model" && !profile.find((c) => c.name === config.x)?.numeric)
      set({
        ...config,
        x: profile.find((c) => c.numeric && c.name !== config.y)?.name || "",
      });
    show(t);
  }
  function go(step: Step) {
    const next = defaults(rows);
    if (profile.find((c) => c.name === step.column)?.numeric)
      next.y = step.column;
    if (next.x === next.y)
      next.x =
        profile.find((c) => c.numeric && c.name !== next.y)?.name || next.y;
    if (step.action === "Compare groups") {
      next.kind = "Group means";
      if (step.column && step.column !== next.y) next.group = step.column;
    }
    if (
      step.action === "Fit model" &&
      profile.find((c) => c.name === next.x)?.date
    )
      next.x = profile.find((c) => c.numeric && c.name !== next.y)?.name || "";
    set(next);
    show(
      step.action === "Fit model"
        ? "Model"
        : step.action === "Simulate mean"
          ? "Simulation"
          : "Explore",
    );
  }
  return (
    <div className={"studio" + (light ? " light" : "")}>
      <header>
        <button
          className="mark"
          title={account ? "Dashboard" : "Open workflows"}
          aria-label={account ? "Dashboard" : "Open workflows"}
          onClick={async () => {
            if (!account) return open("library");
            await saved();
            location.href = "/dashboard";
          }}
        >
          <span className="logo" />
          Numa
        </button>
        <span className="divider">/</span>
        <input
          className="title"
          aria-label="Workflow title"
          maxLength={80}
          value={book.title}
          onChange={(e) => update({ ...book, title: e.target.value })}
          onBlur={() => {
            if (!book.title.trim())
              update({ ...book, title: "Untitled study" });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <small className="saved" role="status">
          <Check size={14} /> {status}
        </small>
        <span className="spacer" />
        {account && (
          <button
            aria-label="Sign out"
            className="icon"
            title="Sign out"
            onClick={async () => {
              await saved();
              logout();
              location.replace("/");
            }}
          >
            <LogOut size={17} />
          </button>
        )}
        <button
          className="icon"
          title="Workflows"
          aria-label="Workflows"
          onClick={() => open("library")}
        >
          <FolderOpen size={18} />
        </button>
        <button
          className="icon"
          title="Toggle theme"
          aria-label="Toggle theme"
          onClick={() => {
            theme(!light);
            localStorage.setItem("numa-theme", light ? "dark" : "light");
          }}
        >
          {light ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <button onClick={() => open("new")}>
          <Plus size={16} />
          Import
        </button>
        <button className="primary" onClick={() => open("export")}>
          <Download size={16} />
          Export
        </button>
      </header>
      <nav>
        {tabs.map(([t, Icon]) => (
          <button
            key={t}
            aria-pressed={tab === t}
            className={t === tab ? "active" : ""}
            onClick={() => navigate(t)}
          >
            <Icon size={16} />
            {t}
          </button>
        ))}
        <button
          className={"spacer" + (assistant ? " active" : "")}
          onClick={() => chat(!assistant)}
        >
          <Sparkles size={16} />
          Assistant
        </button>
      </nav>
      {error && (
        <button role="alert" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
      <div className={"body" + (assistant ? " split" : "")}>
        <main>
          <div className="flex heading">
            <div>
              <small className="eyebrow">
                <Layers3 size={15} /> Unified table / v
                {book.versions.length}
              </small>
              <h1>{book.title || "Untitled study"}</h1>
            </div>
            <button className="spacer" onClick={() => open("examples")}>
              <FlaskConical size={15} /> Examples
            </button>
            <button onClick={() => open("append")}>
              <Plus size={15} />
              Add files
            </button>
          </div>
          <div className="metrics">
            {[
              [book.sources.length, "Sources"],
              [rows.length, "Records"],
              [profile.length, "Fields"],
              [blanks, "Blank cells"],
            ].map(([v, l]) => (
              <button
                key={l}
                onClick={() =>
                  l === "Sources"
                    ? open("sources")
                    : navigate(l === "Records" ? "Data" : "Quality")
                }
              >
                <small>{l}</small>
                <strong>{v}</strong>
              </button>
            ))}
          </div>
          {book.study && (
            <CaseFile
              rows={rows}
              review={(pending) => {
                update({ ...book, pending });
                chat(true);
                if (window.innerWidth <= 840) window.scrollTo({ top: 0 });
              }}
              test={() => navigate("Model")}
            />
          )}
          {["Explore", "Model", "Simulation"].includes(tab) && (
            <Analysis
              key={
                book.id + tab + book.versions.length + JSON.stringify(config)
              }
              rows={rows}
              config={config}
              set={set}
              light={light}
              mode={tab}
            />
          )}
          {tab === "Data" && (
            <Table key={book.id + book.versions.length} rows={rows} />
          )}
          {tab === "Quality" && (
            <article>
              <h2>Field quality</h2>
              <p>
                Blank cells exclude text codes such as NA. Inspect mixed fields
                before modeling.
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Field",
                        "Type",
                        "Unique",
                        "Blanks",
                        "Complete",
                        "Range",
                      ].map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {profile.map((c) => (
                      <tr key={c.name}>
                        <td>{c.name}</td>
                        <td>
                          {c.numeric
                            ? c.invalid
                              ? "Mixed · " + c.invalid + " excluded"
                              : "Number"
                            : c.date
                              ? "Date"
                              : "Text"}
                        </td>
                        <td>{c.unique}</td>
                        <td>{c.blank}</td>
                        <td>
                          <meter
                            value={rows.length - c.blank}
                            max={rows.length}
                          />{" "}
                          {((1 - c.blank / rows.length) * 100).toFixed(1)}%
                        </td>
                        <td>
                          {c.numeric
                            ? fmt(Math.min(...c.numbers)) +
                              " – " +
                              fmt(Math.max(...c.numbers))
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}
          {tab === "History" && (
            <article>
              <h2>Version history</h2>
              <p>
                Restoring creates a new version. Earlier records remain
                available.
              </p>
              {book.versions
                .map((v, i) => (
                  <div className="item" key={i}>
                    <div>
                      <b>
                        v{i + 1} · {v.title}
                      </b>
                      <p>
                        {v.rows.length} rows ·{" "}
                        {v.at ? new Date(v.at).toLocaleString() : "Example"}
                      </p>
                    </div>
                    {i < book.versions.length - 1 ? (
                      <button
                        onClick={() =>
                          revision("Restored v" + (i + 1), v.rows, {
                            restore: i + 1,
                          })
                        }
                      >
                        Restore
                      </button>
                    ) : (
                      <small>Current</small>
                    )}
                  </div>
                ))
                .reverse()}
            </article>
          )}
          <div className="flex files">
            <small>Sources</small>
            {book.sources.map((s, i) => (
              <button key={i} onClick={() => open("sources")}>
                <FileSpreadsheet size={14} />
                {s.name}
              </button>
            ))}
          </div>
        </main>
        {assistant && (
          <Assistant
            key={book.id + ":" + book.versions.length}
            rows={rows}
            pending={book.pending}
            save={(pending) => update({ ...book, pending })}
            close={() => chat(false)}
            go={go}
            apply={(step, next) =>
              revision(step.action + " " + step.column, next, step)
            }
          />
        )}
      </div>
      {["new", "append", "practice"].includes(modal) && (
        <Importer
          practice={modal === "practice"}
          existing={modal === "append" ? rows : []}
          close={() => open("")}
          commit={(sources, rows, recipe) => {
            const base: Doc =
              modal === "append"
                ? book
                : {
                    id: crypto.randomUUID(),
                    title:
                      modal === "practice"
                        ? "Three-hospital practice"
                        : sources[0].name.split(".")[0] +
                          (sources.length > 1 ? " collection" : ""),
                    updated: 0,
                    sources: [],
                    versions: [],
                    study: modal === "practice" ? "glucose" : undefined,
                  };
            revision("Imported " + sources.length + " sources", rows, recipe, {
              ...base,
              sources: [...base.sources, ...sources],
            });
          }}
        />
      )}
      {["library", "export", "sources", "examples"].includes(modal) && (
        <div
          className="veil"
          onKeyDown={(e) => {
            if (e.key === "Escape") open("");
          }}
        >
          <div className="dialog small" role="dialog" aria-modal="true">
            <div className="flex">
              <h2>
                {modal === "examples"
                  ? "Try the three-hospital study"
                  : modal === "library"
                    ? "Your workflows"
                    : modal === "export"
                      ? "Export version " + book.versions.length
                      : "Source lineage"}
              </h2>
              <button className="spacer" onClick={() => open("")}>
                Close
              </button>
            </div>
            {modal === "examples" && (
              <>
                <p>
                  Three hospitals sent synthetic glucose and A1C results that
                  don’t line up. Each example opens a fresh copy. Your previous
                  edits stay in Workflows on this device.
                </p>
                <button className="primary full" onClick={() => load(demo())}>
                  Clean it up yourself · 89 rows
                </button>
                <button className="full" onClick={() => load(cleanDemo())}>
                  Skip to the cleaned study · 84 rows
                </button>
                <h3>Open one hospital’s file</h3>
                {sample.sources.map((s, i) => (
                  <button
                    className="suggest"
                    key={s.name}
                    onClick={() => load(demo(i))}
                  >
                    <FileSpreadsheet size={16} />
                    {s.name}
                    <small>
                      {s.rows.length} rows · {i === 1 ? "mmol/L" : "mg/dL"}
                    </small>
                  </button>
                ))}
                <h3>Practice merging files</h3>
                <p>
                  Align the sample IDs and convert West’s glucose readings from
                  mmol/L to mg/dL.
                </p>
                <button className="suggest" onClick={() => open("practice")}>
                  Combine the raw tables <Layers3 size={16} />
                </button>
              </>
            )}
            {modal === "library" && (
              <>
                <p>
                  {account?.key
                    ? "Saved in your local account."
                    : "Guest workflows are shared in this browser."}
                  Export before clearing site data.
                </p>
                <div className="controls">
                  <input
                    placeholder="Find a workflow"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <button className="primary" onClick={() => open("new")}>
                    New workflow
                  </button>
                </div>
                {books
                  .filter((b) =>
                    b.title.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((b) => (
                    <div key={b.id} className="item">
                      <button onClick={() => load(b)}>
                        {b.title} · v{b.versions.length}
                      </button>
                      <button
                        title="Duplicate"
                        onClick={() => {
                          const copy = {
                            ...b,
                            id: crypto.randomUUID(),
                            title: b.title + " copy",
                          };
                          load(copy);
                          update(copy);
                        }}
                      >
                        Duplicate
                      </button>
                      <button
                        aria-label={"Delete " + b.title}
                        onClick={async () => {
                          if (
                            confirm(
                              "Delete this local workflow and all versions?",
                            )
                          ) {
                            await persist(b, true, account);
                            library(await recent(account));
                            if (book.id === b.id) load(sample);
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                <button
                  className="full"
                  onClick={() => load({ ...sample, id: crypto.randomUUID() })}
                >
                  Open fresh example
                </button>
              </>
            )}
            {modal === "export" && (
              <>
                <p>
                  Current table includes provenance. Spreadsheet CSV and TSV
                  guard against formulas. The audit JSON includes original
                  source values and all versions.
                </p>
                {["csv", "tsv", "xlsx", "json", "parquet", "audit.json"].map(
                  (f) => (
                    <button
                      className="suggest"
                      key={f}
                      onClick={async () => {
                        try {
                          await exportBook(book, f);
                        } catch (e) {
                          fail(errorMessage(e));
                        }
                        open("");
                      }}
                    >
                      {f.toUpperCase()}
                      <Download size={15} />
                    </button>
                  ),
                )}
              </>
            )}
            {modal === "sources" &&
              book.sources.map((s, i) => (
                <details key={i} open>
                  <summary>
                    {s.name} · {s.rows.length} records
                  </summary>
                  {s.headers.map((c) => (
                    <p key={c}>
                      {c} → {s.map[c]} {s.scale[c] && " × " + s.scale[c]}
                    </p>
                  ))}
                </details>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
