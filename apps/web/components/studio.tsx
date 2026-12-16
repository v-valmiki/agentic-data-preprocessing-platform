"use client";
import { useEffect, useReducer, useRef, useState } from "react";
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
  Workflow,
} from "lucide-react";
import {
  columns,
  dataFields,
  fmt,
  keys,
  origin,
  type Row,
  type Book,
  type Step,
} from "@/lib/lab";
import { cleanDemo, demo, problems, sites } from "@/lib/sample";
import { CaseFile } from "./case-file";
import { errorMessage } from "@/lib/statistics";
import { exportBook, recent, persist, saved } from "@/lib/files";
import { logout, type Account } from "@/lib/accounts";
import { CircleHelp, LogOut } from "lucide-react";
import { Tour, type Stop } from "./tour";
import { Analysis, defaults, Select } from "./analysis";
import { Importer } from "./importer";
import { AgentPanel } from "./agent-panel";
import { modelToken } from "./model-access";
import { Trace } from "./trace";
import { forgetConnection, readConnection } from "@/lib/agent/connection";
import { describeStep } from "@/lib/agent/findings";
import type { Agent, Memory } from "@/lib/agent/graph";
const tabs = [
  ["Explore", ChartNoAxesCombined],
  ["Data", Table2],
  ["Quality", Activity],
  ["Model", SlidersHorizontal],
  ["Simulation", FlaskConical],
  ["History", History],
  ["Trace", Workflow],
] as const;
const labels: Record<string, [string, string]> = {
  Explore: [
    "Chart",
    "Draw your table. Choose the columns and Numa explains what it sees.",
  ],
  Data: ["Table", "Read and search every row. To change something, ask Numa."],
  Quality: [
    "Check",
    "See what each column holds and where results are missing.",
  ],
  Model: ["Predict", "Test whether one column can predict another."],
  Simulation: ["Estimate", "See how far an average could be off."],
  History: ["History", "Go back to any earlier version of the table."],
  Trace: ["Trace", "See every step Numa took and why."],
};
const seen = "numa-tour";
function remember() {
  try {
    localStorage.setItem(seen, "1");
  } catch {
    // Without storage the invitation simply shows again.
  }
}
type Doc = Book & { pending?: Step | null; agent?: Memory };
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
          aria-label="Search the table"
          placeholder="Search the table"
          value={term}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
        <Select
          label="From file"
          list={Array.from(new Set(rows.map((r) => r[origin])))}
          value={filter}
          empty="All files"
          onChange={(s) => {
            select(s);
            move(0);
          }}
        />
        <small>{visible.length} rows</small>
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
    [status, report] = useState("Practice data"),
    [config, set] = useState(() => defaults(sample.versions[0].rows)),
    [query, search] = useState(""),
    [touring, tour] = useState(false),
    [invited, invite] = useState(false),
    [agent, setAgent] = useState<Agent | null>(null),
    [traced, trace] = useState(""),
    [, refresh] = useReducer((n: number) => n + 1, 0);
  // The agent works across renders, so it reads the newest document from here.
  const latest = useRef<Doc>(sample),
    live = useRef<Agent | null>(null),
    starting = useRef(0),
    asked = useRef("");
  const current = book.versions.at(-1)!,
    rows = current.rows,
    profile = columns(rows),
    blanks = profile.reduce((s, c) => s + c.blank, 0);
  // Each document has its own agent, which picks up its saved conversation.
  async function begin(request = "") {
    const turn = ++starting.current,
      old = live.current;
    live.current = null;
    old?.stop();
    setAgent(null);
    const { Agent } = await import("@/lib/agent/graph");
    if (turn !== starting.current) return;
    const next: Agent = new Agent(
      {
        rows: () => latest.current.versions.at(-1)!.rows,
        version: () => latest.current.versions.length,
        token: modelToken,
        apply: (changes) => {
          const doc = latest.current;
          update({
            ...doc,
            pending: null,
            versions: [
              ...doc.versions,
              ...changes.map(({ step, rows }) => ({
                title: describeStep(step),
                rows,
                recipe: { ...step, by: "Numa" },
                at: timestamp(),
              })),
            ],
          });
          set(defaults(changes.at(-1)!.rows));
        },
      },
      (save) => {
        if (live.current !== next) return;
        if (save) update({ ...latest.current, agent: next.memory() });
        refresh();
      },
      latest.current.agent,
    );
    live.current = next;
    next.useOwn(readConnection());
    setAgent(next);
    await next.connect();
    if (request && live.current === next) next.send(request);
  }
  function load(b: Doc, request = "") {
    latest.current = b;
    setBook(b);
    begin(request);
    set(defaults(b.versions.at(-1)!.rows));
    show("Explore");
    open("");
    fail("");
    report(b.updated ? "Saved in this browser" : "Practice data");
    window.history.replaceState(
      null,
      "",
      "?document=" + encodeURIComponent(b.id),
    );
  }
  useEffect(() => {
    // Read the address first, because load() rewrites it.
    const params = new URLSearchParams(location.search);
    // Set by the dashboard. Not read from the address, so a link can't ask.
    asked.current ||= sessionStorage.getItem("numa-ask") ?? "";
    sessionStorage.removeItem("numa-ask");
    const request = asked.current;
    recent(account)
      .then((list) => {
        library(list);
        const id = params.get("document");
        const b = list.find((d) => d.id === id);
        if (b) load(b, request);
        else if (id === "example-clean") load(cleanDemo(), request);
        else if (id?.startsWith("example-")) {
          const index = sites.indexOf(id.slice(8));
          if (index >= 0) load(demo(index));
        } else if (id && id !== "example" && account) {
          location.replace("/dashboard");
          return;
        } else load(demo(), request);
        if (params.has("tour")) {
          window.history.replaceState(
            null,
            "",
            "?document=" + (id || "example"),
          );
          remember();
          tour(true);
        } else invite(!localStorage.getItem(seen));
        if (params.has("new")) open("new");
        if (params.has("practice")) open("practice");
        const view = params.get("view");
        if (view && tabs.some(([t]) => t === view)) show(view);
        chat(!!request || window.innerWidth > 840);
        theme(localStorage.getItem("numa-theme") === "light");
      })
      .catch(() =>
        fail("Local storage unavailable. Export your data before leaving."),
      );
    // Opening a document again when load changes would discard the conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);
  function update(b: Doc) {
    // Each experiment gets its own saved document on first edit.
    const next = {
      ...b,
      id: b.updated ? b.id : crypto.randomUUID(),
      updated: timestamp(),
    };
    latest.current = next;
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
        report("Saved in this browser");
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
  function startTour() {
    remember();
    invite(false);
    open("");
    tour(true);
  }
  const unfinished = !!book.study && problems.some((p) => p.open(rows) > 0);
  const stops: Stop[] = [
    {
      title: "Welcome to Numa",
      text: "Numa joins several messy files into one table, helps you fix the mistakes, and keeps a record of every change. This tour takes about a minute.",
      tab: "Explore",
    },
    {
      at: "files",
      title: "Bring in your files",
      text: "Add files puts more files into this table. To start fresh with your own data, choose New at the top. Your files stay in this browser.",
      tab: "Explore",
    },
    {
      at: "numbers",
      title: "Your table at a glance",
      text: "How many files, rows, columns and empty cells you have. A row count that looks wrong is often the first clue that something needs fixing.",
      tab: "Explore",
    },
    ...(book.study
      ? [
          {
            at: "case",
            title: "A practice study to learn on",
            text: "These three hospital files contain five planted mistakes. Ask Numa to fix them all, or use Review fix to go one at a time.",
            tab: "Explore",
          },
        ]
      : []),
    {
      at: "tabs",
      title: "Seven ways to look at one table",
      text: "Chart draws it. Table lists every row. Check finds gaps. Predict tests a pattern. Estimate shows how sure an average is. History lets you go back. Trace shows how Numa worked.",
      tab: "Explore",
    },
    {
      at: "view",
      title: "Draw a chart",
      text: "Choose what goes left to right, bottom to top, and how to color it. The sentence below the chart explains what it shows.",
      tab: "Explore",
    },
    {
      at: "assistant",
      title: "Ask Numa",
      text: "Say what you need in your own words, even several things at once. Numa works out the steps, shows its plan and waits. Your data only changes when you press Apply.",
      tab: "Explore",
      assistant: true,
    },
    {
      at: "view",
      title: "Undo anything",
      text: "History keeps every version of your table. Restore an earlier one whenever you change your mind.",
      tab: "History",
    },
    {
      at: "export",
      title: "Take the result with you",
      text: "Download the finished table for Excel or another tool. The audit file also records every step you took.",
      tab: "Explore",
    },
    {
      at: "help",
      title: "That’s everything",
      text: unfinished
        ? "Now try it: press “Ask Numa to fix this”. You can replay this tour from Help at any time."
        : "You can replay this tour from Help at any time.",
      tab: "Explore",
    },
  ];
  return (
    <div className={"studio" + (light ? " light" : "")}>
      {touring && (
        <Tour
          stops={stops}
          visit={(stop) => {
            if (stop.tab) show(stop.tab);
            if (stop.assistant) chat(true);
          }}
          last={unfinished ? "Try it" : "Done"}
          close={() => {
            tour(false);
            show("Explore");
            window.setTimeout(() =>
              document
                .querySelector(unfinished ? '[data-tour="case"]' : "header")
                ?.scrollIntoView({ block: "center" }),
            );
          }}
        />
      )}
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
              forgetConnection();
              location.replace("/");
            }}
          >
            <LogOut size={17} />
          </button>
        )}
        <button data-tour="help" onClick={startTour}>
          <CircleHelp size={18} />
          Help
        </button>
        <button
          title="Your workflows"
          aria-label="Workflows"
          onClick={() => open("library")}
        >
          <FolderOpen size={18} />
          <span className="wide">Workflows</span>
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
          New<span className="wide"> workflow</span>
        </button>
        <button
          className="primary"
          data-tour="export"
          onClick={() => open("export")}
        >
          <Download size={16} />
          Download
        </button>
      </header>
      <nav data-tour="tabs" aria-label="Views">
        {tabs.map(([t, Icon]) => (
          <button
            key={t}
            title={labels[t][1]}
            aria-pressed={tab === t}
            className={t === tab ? "active" : ""}
            onClick={() => navigate(t)}
          >
            <Icon size={16} />
            {labels[t][0]}
          </button>
        ))}
        <button
          className={"spacer" + (assistant ? " active" : "")}
          onClick={() => chat(!assistant)}
        >
          <Sparkles size={16} />
          Ask Numa
        </button>
      </nav>
      {invited && !touring && (
        <div className="invite">
          <p>New to Numa? A one-minute tour shows what everything does.</p>
          <button className="primary" onClick={startTour}>
            Start the tour
          </button>
          <button
            onClick={() => {
              invite(false);
              remember();
            }}
          >
            No thanks
          </button>
        </div>
      )}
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
                <Layers3 size={15} /> Version {book.versions.length}
                {current.title && ": " + current.title}
              </small>
              <h1>{book.title || "Untitled study"}</h1>
            </div>
            <button className="spacer" onClick={() => open("examples")}>
              <FlaskConical size={15} /> Examples
            </button>
            <button data-tour="files" onClick={() => open("append")}>
              <Plus size={15} />
              Add files
            </button>
          </div>
          {tab === "Explore" && (
            <div className="metrics" data-tour="numbers">
              {[
                [book.sources.length, "Files"],
                [rows.length, "Rows"],
                [dataFields(rows).length, "Columns"],
                [blanks, "Empty cells"],
              ].map(([v, l]) => (
                <button
                  key={l}
                  onClick={() =>
                    l === "Files"
                      ? open("sources")
                      : navigate(l === "Rows" ? "Data" : "Quality")
                  }
                >
                  <small>{l}</small>
                  <strong>{v}</strong>
                </button>
              ))}
            </div>
          )}
          {tab === "Explore" && book.study && (
            <CaseFile
              rows={rows}
              review={(pending) => {
                update({ ...book, pending });
                chat(true);
              }}
              ask={(request) => {
                if (book.pending) update({ ...book, pending: null });
                chat(true);
                agent?.send(request);
              }}
              test={() => navigate("Model")}
            />
          )}
          <div data-tour="view">
            <p className="about">{labels[tab][1]}</p>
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
                <h2>Check each column</h2>
                <p>
                  Look for empty cells, and for number columns that contain
                  words or codes such as NA.
                </p>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Column",
                          "Contains",
                          "Different values",
                          "Empty",
                          "Filled in",
                          "Lowest to highest",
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
                                ? "Numbers, except " + c.invalid
                                : "Numbers"
                              : c.date
                                ? "Dates"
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
            {tab === "Trace" && (
              <Trace
                agent={agent}
                selected={traced}
                select={trace}
                ask={() => chat(true)}
              />
            )}
            {tab === "History" && (
              <article>
                <h2>Version history</h2>
                <p>
                  Every change is saved as a version. Restoring one adds it as
                  the newest, so nothing is lost.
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
          </div>
          <div className="flex files">
            <small>Files in this table</small>
            {book.sources.map((s, i) => (
              <button key={i} onClick={() => open("sources")}>
                <FileSpreadsheet size={14} />
                {s.name}
              </button>
            ))}
          </div>
        </main>
        {assistant && (
          <AgentPanel
            agent={agent}
            rows={rows}
            versions={book.versions}
            light={light}
            pending={book.pending}
            save={(pending) => update({ ...book, pending })}
            apply={(step, next) => revision(describeStep(step), next, step)}
            close={() => chat(false)}
            enlarge={(config) => {
              set(config);
              show("Explore");
            }}
            trace={(id) => {
              trace(id);
              show("Trace");
            }}
            restart={() => {
              update({ ...book, agent: undefined });
              begin();
            }}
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
            if (modal !== "append") begin();
            chat(true);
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
                      ? "Download version " + book.versions.length
                      : "Files in this table"}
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
                  Choose a format. Every row says which file it came from. The
                  audit file also holds your original values and every version.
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
