import { useState } from "react";
import { rulesName, type Agent, type Run, type Span } from "@/lib/agent/graph";
import { Select } from "./analysis";
import { icons, seconds } from "./agent-panel";

const nodes = [
  ["think", "Think", "Choose the next step"],
  ["act", "Act", "Use a tool on the table"],
  ["review", "Review", "Wait for your approval"],
] as const;
const length = (s: Span) => (s.end ?? s.start) - s.start;
const states: Record<Run["status"], string> = {
  working: "Working",
  waiting: "Waiting for you",
  done: "Finished",
  stopped: "Stopped",
  failed: "Failed",
};

// Every step of a run: which part of the agent acted, on what, for how long.
export function Trace({
  agent,
  selected,
  select,
  ask,
}: {
  agent: Agent | null;
  selected: string;
  select: (id: string) => void;
  ask: () => void;
}) {
  const [open, toggle] = useState("");
  const runs = agent?.runs ?? [],
    run = runs.find((r) => r.id === selected) ?? runs.at(-1);
  if (!run)
    return (
      <article>
        <h2>Nothing to trace yet</h2>
        <p>
          Ask Numa for something and every step it takes will appear here, with
          what went in, what came out and how long it took.
        </p>
        <button className="primary" onClick={ask}>
          Ask Numa
        </button>
      </article>
    );
  // Time spent waiting for a person is listed, but left off the time axis.
  const worked = run.spans.filter((s) => s.node !== "review"),
    total = Math.max(
      1,
      worked.reduce((sum, s) => sum + length(s), 0),
    );
  const before = new Map<string, number>();
  worked.reduce((at, s) => {
    before.set(s.id, at);
    return at + length(s);
  }, 0);
  const tokens = run.spans.reduce(
    (n, s) => n + (s.tokens ? s.tokens.input + s.tokens.output : 0),
    0,
  );
  const now =
    run.status === "working" || run.status === "waiting"
      ? run.spans.at(-1)?.node
      : undefined;
  return (
    <article className="trace">
      <div className="controls">
        <Select
          label="Request"
          value={run.id}
          list={runs.map((r) => r.id).reverse()}
          names={Object.fromEntries(runs.map((r) => [r.id, r.request]))}
          onChange={select}
        />
      </div>
      <dl className="facts">
        {[
          ["Status", states[run.status]],
          ["Planned by", run.planner],
          ["Steps", run.spans.length],
          ["Working time", seconds(total)],
          ...(tokens ? [["Tokens", tokens.toLocaleString("en-US")]] : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <ol className="graph" aria-label="How the agent works">
        {nodes.map(([id, name, what]) => {
          const Icon = icons[id],
            n = run.spans.filter((s) => s.node === id).length;
          return (
            <li key={id} data-node={id} data-now={now === id} data-used={n > 0}>
              <Icon size={18} />
              <b>{name}</b>
              <small>{what}</small>
              <strong>{n}×</strong>
            </li>
          );
        })}
      </ol>
      <p>
        Numa thinks, then either uses a tool or asks for your approval, and
        thinks again with the result. It repeats until the request is done.
        LangGraph runs this loop in your browser.
        {run.planner !== rulesName &&
          " LangChain connects it to the model" +
            (run.traceId ? ", and Langfuse keeps a copy of the trace." : ".")}
      </p>
      <ol className="spans">
        {run.spans.map((s) => {
          const Icon = icons[s.node],
            shown = open === s.id;
          return (
            <li key={s.id} data-node={s.node} data-wrong={!!s.error}>
              <button
                aria-expanded={shown}
                onClick={() => toggle(shown ? "" : s.id)}
              >
                <Icon size={16} />
                <span>
                  {s.label}
                  <small>{s.error || s.note || s.plan?.reason}</small>
                </span>
                {s.node === "review" ? (
                  <small className="wait">
                    {s.end ? "waited " + seconds(length(s)) : "waiting for you"}
                  </small>
                ) : (
                  <span className="lane" aria-hidden="true">
                    <i
                      style={{
                        left: (before.get(s.id)! / total) * 100 + "%",
                        width: Math.max(1, (length(s) / total) * 100) + "%",
                      }}
                    />
                  </span>
                )}
                <small>
                  {s.node === "review" ? "" : s.end ? seconds(length(s)) : "…"}
                </small>
              </button>
              {shown && (
                <div className="detail">
                  {s.tokens && (
                    <p>
                      {s.tokens.input.toLocaleString("en-US")} tokens read,{" "}
                      {s.tokens.output.toLocaleString("en-US")} written
                    </p>
                  )}
                  {s.input !== undefined && (
                    <>
                      <small>Went in</small>
                      <pre>{JSON.stringify(s.input, null, 2)}</pre>
                    </>
                  )}
                  {s.output !== undefined && (
                    <>
                      <small>Came out</small>
                      <pre>
                        {typeof s.output === "string"
                          ? s.output
                          : JSON.stringify(s.output, null, 2)}
                      </pre>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {run.error && <p role="alert">{run.error}</p>}
      {run.traceId && (
        <p>
          Langfuse trace <code>{run.traceId}</code>
        </p>
      )}
    </article>
  );
}
