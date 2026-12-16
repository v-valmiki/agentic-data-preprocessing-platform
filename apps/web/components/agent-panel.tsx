import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  Brain,
  Check,
  ChevronRight,
  Hand,
  Maximize2,
  Sparkles,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { columns, dataFields, type Row, type Step } from "@/lib/lab";
import { describeStep, findProblems, previewSteps } from "@/lib/agent/findings";
import type { Agent, Run, Span } from "@/lib/agent/graph";
import type { ChartConfig } from "@/lib/agent/execute";
import { Chart, defaults, describe } from "./analysis";
import { StepEditor } from "./step-editor";
import { ModelAccess } from "./model-access";

export const icons = { think: Brain, act: Wrench, review: Hand };
export const seconds = (ms: number) =>
  ms < 1000
    ? Math.max(1, Math.round(ms)) + " ms"
    : (ms / 1000).toFixed(1) + " s";
const plural = (n: number, word: string) =>
  n.toLocaleString("en-US") + " " + word + (n === 1 ? "" : "s");

// Only bold and bullet lists, so model text can never inject markup.
function Prose({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] =>
    s
      .split(/\*\*(.+?)\*\*/g)
      .map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
  return (
    <div className="prose">
      {text
        .split(/\n+/)
        .filter((l) => l.trim())
        .map((l, i) => (
          <p key={i} data-item={/^\s*[-*]\s/.test(l)}>
            {bold(l.replace(/^\s*[-*]\s+/, "").replace(/^#+\s*/, ""))}
          </p>
        ))}
    </div>
  );
}

function Plan({
  span,
  rows,
  decide,
}: {
  span: Span;
  rows: Row[];
  decide: (steps: Step[]) => void;
}) {
  const steps = span.plan!.steps,
    [off, toggle] = useState<number[]>([]);
  const chosen = steps.filter((_, i) => !off.includes(i));
  const changes = useMemo(
    () =>
      previewSteps(
        rows,
        steps.filter((_, i) => !off.includes(i)),
      ),
    [rows, steps, off],
  );
  const good = changes.filter((c) => !c.error).length,
    after = changes.at(-1)?.rows.length ?? rows.length;
  return (
    <section className="plan" aria-label="Plan waiting for your approval">
      <h3>Here’s my plan</h3>
      <p>{span.plan!.reason}</p>
      <ol>
        {steps.map((s, i) => {
          const c = off.includes(i) ? undefined : changes[chosen.indexOf(s)];
          return (
            <li key={i}>
              <label>
                <input
                  type="checkbox"
                  checked={!off.includes(i)}
                  onChange={() =>
                    toggle(
                      off.includes(i)
                        ? off.filter((n) => n !== i)
                        : [...off, i],
                    )
                  }
                />
                <span>
                  <b>{describeStep(s)}</b>
                  <small data-wrong={!!c?.error}>
                    {!c
                      ? "Skipped"
                      : c.error
                        ? c.error
                        : c.removed
                          ? plural(c.removed, "row") + " removed"
                          : s.action.startsWith("Sort")
                            ? "Changes the order only"
                            : plural(c.changed, "row") +
                              " changed" +
                              (c.example ? ", such as " + c.example : "")}
                  </small>
                </span>
              </label>
            </li>
          );
        })}
      </ol>
      <p className="total">
        {plural(rows.length, "row")} now, {after.toLocaleString("en-US")} after.
        You can undo this in History.
      </p>
      <div className="flex">
        <button
          className="primary"
          disabled={!good}
          onClick={() => decide(chosen)}
        >
          <Check size={16} /> Apply {plural(good, "change")}
        </button>
        <button className="quiet" onClick={() => decide([])}>
          Don’t apply
        </button>
      </div>
    </section>
  );
}

function InlineChart({
  config,
  rows,
  light,
  enlarge,
}: {
  config: ChartConfig;
  rows: Row[];
  light: boolean;
  enlarge: () => void;
}) {
  const view = useMemo(() => describe(rows, config), [rows, config]);
  if (!view.option) return null;
  return (
    <figure>
      <figcaption>
        {view.title}
        <button
          className="icon spacer"
          aria-label="Open this chart in the workspace"
          title="Open larger"
          onClick={enlarge}
        >
          <Maximize2 size={15} />
        </button>
      </figcaption>
      <Chart option={view.option} light={light} small />
    </figure>
  );
}

function Artifact({
  span,
  versions,
  light,
  enlarge,
}: {
  span: Span;
  versions: { rows: Row[] }[];
  light: boolean;
  enlarge: (c: ChartConfig) => void;
}) {
  const a = span.artifact;
  if (!a) return null;
  if (a.type === "chart") {
    const rows = versions[a.version - 1]?.rows;
    return rows ? (
      <InlineChart
        config={a.config}
        rows={rows}
        light={light}
        enlarge={() => enlarge(a.config)}
      />
    ) : null;
  }
  if (a.type === "numbers")
    return (
      <section className="figures">
        <small>{a.title}</small>
        <dl>
          {a.items.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  if (a.type === "findings")
    return a.items.length ? (
      <ul className="found">
        {a.items.map((f) => (
          <li key={f.title}>
            <span>{f.title}</span>
            <small>
              {plural(f.count, "row")}
              {f.fix ? "" : " · your call"}
            </small>
          </li>
        ))}
      </ul>
    ) : null;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {a.head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {a.body.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c || "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Steps({ run, trace }: { run: Run; trace: () => void }) {
  const working = run.status === "working",
    [choice, choose] = useState<boolean | null>(null),
    open = choice ?? working;
  const shown = run.spans.filter(
    (s) => s.node !== "think" || !s.end || s.error,
  );
  return (
    <div className="steps">
      <button
        className="toggle"
        aria-expanded={open}
        onClick={() => choose(!open)}
      >
        <ChevronRight size={15} />
        {working ? (
          <span className="live">{run.spans.at(-1)?.label ?? "Starting"}…</span>
        ) : (
          <span>
            {plural(run.spans.length, "step")} · {seconds(run.ms ?? 0)}
          </span>
        )}
      </button>
      {open && (
        <>
          <ol>
            {shown.map((s) => {
              const Icon = icons[s.node];
              return (
                <li key={s.id} data-node={s.node} data-wrong={!!s.error}>
                  <Icon size={15} />
                  <span>
                    {s.label}
                    {(s.error || s.note) && <small>{s.error || s.note}</small>}
                  </span>
                </li>
              );
            })}
          </ol>
          {!working && (
            <button className="link" onClick={trace}>
              See the full trace
            </button>
          )}
        </>
      )}
    </div>
  );
}

type Props = {
  agent: Agent | null;
  rows: Row[];
  versions: { rows: Row[] }[];
  light: boolean;
  pending?: Step | null;
  save: (s: Step | null) => void;
  apply: (s: Step, rows: Row[]) => void;
  close: () => void;
  enlarge: (c: ChartConfig) => void;
  trace: (run: string) => void;
  restart: () => void;
};
export function AgentPanel({
  agent,
  rows,
  versions,
  light,
  pending,
  save,
  apply,
  close,
  enlarge,
  trace,
  restart,
}: Props) {
  const [text, write] = useState(""),
    end = useRef<HTMLDivElement>(null);
  const runs = agent?.runs ?? [],
    run = agent?.run,
    waiting = agent?.waiting,
    size = runs.length + ":" + run?.spans.length + ":" + run?.status;
  useEffect(() => {
    // Follow the newest step, but leave the page itself where it is.
    const box = end.current?.parentElement;
    box?.scrollTo({ top: box.scrollHeight });
  }, [size]);
  const ideas = useMemo(() => {
    const { x, y, group } = defaults(rows),
      short = (c: string) => c.replace(/\s*\([^)]*\)$/, ""),
      numbers = columns(rows).filter(
        (c) => c.numeric && dataFields(rows).includes(c.name),
      ).length,
      fixes = findProblems(rows).filter((f) => f.fix).length;
    return [
      fixes
        ? "Clean this up" +
          (numbers > 1 ? `, then chart ${short(y)} against ${short(x)}` : "")
        : "Check this table for problems",
      ...(fixes ? ["What’s wrong with this table?"] : []),
      ...(group && y ? [`Compare ${short(y)} by ${group}`] : []),
      ...(numbers > 1 && x !== y
        ? [`Can ${short(x)} predict ${short(y)}? Test a prediction`]
        : []),
    ];
  }, [rows]);
  function send(t: string) {
    if (!t.trim() || !agent || agent.busy) return;
    write("");
    agent.send(t);
  }
  return (
    <aside data-tour="assistant" className="agent">
      <div className="flex top">
        <Sparkles className="accent" size={19} />
        <h2>Numa</h2>
        {runs.length > 0 && !pending && (
          <button className="spacer quiet" onClick={restart}>
            New chat
          </button>
        )}
        <button
          aria-label="Close assistant"
          className={"icon" + (runs.length && !pending ? "" : " spacer")}
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      {pending ? (
        <div className="log">
          <StepEditor rows={rows} step={pending} save={save} apply={apply} />
        </div>
      ) : (
        <>
          <div className="log">
            {!runs.length && (
              <div className="welcome">
                <p>
                  Tell me what you need in your own words. I’ll look at the
                  table, work out the steps and show you each one. Your data
                  only changes when you approve it.
                </p>
                {ideas.map((t) => (
                  <button
                    className="suggest"
                    key={t}
                    disabled={!agent}
                    onClick={() => send(t)}
                  >
                    {t}
                    <ChevronRight size={15} />
                  </button>
                ))}
                <button
                  className="link"
                  onClick={() =>
                    save({ action: "Trim whitespace", column: "", value: "" })
                  }
                >
                  Or do one cleaning step by hand
                </button>
              </div>
            )}
            {runs.map((r) => {
              const planned = r.spans.some((s) => s.plan);
              return (
                <article className="turn" key={r.id}>
                  <p className="said">{r.request}</p>
                  <Steps run={r} trace={() => trace(r.id)} />
                  {r.spans.map((s) => (
                    <div key={s.id} className="piece">
                      {s.node === "think" && s.text && <Prose text={s.text} />}
                      {!(planned && s.artifact?.type === "findings") && (
                        <Artifact
                          span={s}
                          versions={versions}
                          light={light}
                          enlarge={enlarge}
                        />
                      )}
                      {s.plan &&
                        (s.end ? (
                          <p
                            className="decided"
                            data-no={!s.label.includes("approved")}
                          >
                            {s.label}
                            {s.answer?.kind === "plan" && s.answer.feedback && (
                              <small>You said: {s.answer.feedback}</small>
                            )}
                          </p>
                        ) : (
                          <Plan
                            span={s}
                            rows={rows}
                            decide={(approved) =>
                              agent!.reply({ kind: "plan", approved })
                            }
                          />
                        ))}
                      {s.question && (
                        <section className="plan">
                          <h3>{s.question.text}</h3>
                          {s.end
                            ? s.answer?.kind === "reply" && (
                                <p>You answered: {s.answer.text}</p>
                              )
                            : s.question.options.map((o) => (
                                <button
                                  className="suggest"
                                  key={o}
                                  onClick={() =>
                                    agent!.reply({ kind: "reply", text: o })
                                  }
                                >
                                  {o}
                                  <ChevronRight size={15} />
                                </button>
                              ))}
                        </section>
                      )}
                    </div>
                  ))}
                  {r.status === "stopped" && (
                    <p className="decided">Stopped.</p>
                  )}
                  {r.status === "failed" && (
                    <p className="decided" data-no role="alert">
                      {r.error}
                    </p>
                  )}
                </article>
              );
            })}
            <div ref={end} />
          </div>
          <div className="compose">
            <textarea
              maxLength={2000}
              value={text}
              aria-label="Message Numa"
              placeholder={
                waiting?.plan
                  ? "Or tell me what to change"
                  : waiting
                    ? "Or type your own answer"
                    : "Ask Numa to clean, compare, chart or predict"
              }
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(text);
                }
              }}
            />
            <div className="flex">
              {agent && <ModelAccess agent={agent} />}
              {agent?.busy ? (
                <button
                  className="spacer"
                  aria-label="Stop"
                  onClick={() => agent.stop()}
                >
                  <Square size={14} /> Stop
                </button>
              ) : (
                <button
                  className="primary spacer"
                  aria-label="Send"
                  disabled={!agent || !text.trim()}
                  onClick={() => send(text)}
                >
                  <ArrowUp size={17} />
                </button>
              )}
            </div>
          </div>
        </>
      )}
      <p className="hidden" role="status">
        {run?.status === "waiting"
          ? "Numa is waiting for you."
          : run?.status === "done"
            ? "Numa finished."
            : ""}
      </p>
    </aside>
  );
}
