import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles, ChevronRight, X, LockKeyhole } from "lucide-react";
import {
  actions,
  cleaning,
  globalOps,
  localPlan,
  keys,
  line,
  origin,
  transform,
  type Step,
  type Row,
} from "@/lib/lab";
import { errorMessage } from "@/lib/statistics";
import { Select } from "./analysis";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
async function auth() {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url!, anon!).auth;
}
const meaning: Partial<Record<Step["action"], string>> = {
  "Trim whitespace": "Removes spaces before and after the text in every cell.",
  "Remove exact duplicates":
    "Removes rows that repeat another row exactly and keeps the first. Check first: two identical rows can be two real measurements.",
  "Drop blank rows":
    "Removes rows where this column is empty. Zeros and text codes stay.",
  "Fill blanks":
    "Writes the same value into every empty cell of this column. Only use it when you know the value.",
  "Mark missing":
    "Empties cells that hold a code such as −999 or NA. The rest of each row stays as it is.",
  "Convert units":
    "Converts every reading to the other unit, then removes the old column.",
  "Filter equals": "Keeps only the rows that match this value.",
  "Keep first per key": "Keeps the first row for each value in this column.",
  "Keep last per key": "Keeps the last row for each value in this column.",
};
const ideas = [
  ["Show a trend", "Show trends"],
  ["Compare groups", "Compare groups"],
  ["Remove repeated rows", "Remove exact duplicates"],
  ["Predict a column", "Fit a model"],
  ["Estimate an average", "Simulate the mean"],
];
type Props = {
  guided?: boolean;
  rows: Row[];
  close: () => void;
  go: (s: Step) => void;
  apply: (s: Step, rows: Row[]) => void;
  save: (s: Step | null) => void;
  pending?: Step | null;
};
export function Assistant({
  rows,
  close,
  go,
  apply,
  save,
  pending,
  guided,
}: Props) {
  const [text, write] = useState(""),
    [reply, respond] = useState(""),
    [cloud, toggle] = useState(false),
    [busy, wait] = useState(false),
    [email, enter] = useState("");
  const step = pending,
    fields = keys(rows).filter(
      (h) => ![line, origin, "Lookup file", "Lookup record"].includes(h),
    );
  const change = useRef<HTMLHeadingElement>(null),
    reviewing = !!step;
  useEffect(() => {
    if (reviewing) change.current?.focus();
  }, [reviewing]);
  const gaps = fields
    .map((column) => ({
      column,
      n: rows.reduce((s, r) => s + Number(!r[column]?.trim()), 0),
    }))
    .sort((a, b) => b.n - a.n)[0];
  async function ask(t: string) {
    if (!t.trim()) return;
    write(t);
    wait(true);
    respond("");
    try {
      let proposal: Step | null = null;
      if (cloud) {
        const client = await auth();
        const { data } = await client.getSession();
        if (!data.session)
          throw Error("Sign in using the email link or Google first.");
        const res = await fetch("/api/lab", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + data.session.access_token,
          },
          body: JSON.stringify({ text: t, columns: fields }),
        });
        const body = await res.json();
        if (!res.ok) throw Error(body.error || "Sign in again.");
        if (body.action === "Clarify") {
          respond(body.question);
          write(t + "\n" + body.question + " ");
          save(null);
          return;
        }
        proposal = body;
      } else proposal = localPlan(t, fields);
      if (!proposal) {
        respond(
          "Choose a single step below, or ask me to compare groups, fit a model or simulate the mean.",
        );
        save(null);
        return;
      }
      if (!cleaning.includes(proposal.action)) {
        go(proposal);
        save(null);
        respond(
          "Review the selected fields in the workspace. You can change them before running the analysis.",
        );
        write("");
        return;
      }
      save(proposal);
    } catch (e) {
      respond(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  let preview: Row[] | undefined,
    problem = "";
  if (step)
    try {
      preview = transform(rows, step);
    } catch (e) {
      problem = errorMessage(e);
    }
  const id = (r: Row) => JSON.stringify([r[origin], r[line]]);
  const after = new Map(preview?.map((r) => [id(r), r]));
  const changes = preview
    ? rows.filter((r) => JSON.stringify(after.get(id(r))) !== JSON.stringify(r))
    : [];
  return (
    <aside data-tour="assistant">
      <div className="flex">
        <Sparkles className="accent" size={19} />
        <h2>Assistant</h2>
        <button
          aria-label="Close assistant"
          className="spacer icon"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <p>
        {cloud
          ? "Your request and column names go to the cloud planner. Leave out anything sensitive."
          : "Ask for a change here. Nothing happens until you approve it, and your data stays in this browser."}
      </p>
      {url && anon && (
        <details>
          <summary>Planner settings</summary>
          <label>
            <input
              type="checkbox"
              checked={cloud}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Use cloud planner
          </label>
          {cloud && (
            <>
              <input
                placeholder="Email address"
                type="email"
                value={email}
                onChange={(e) => enter(e.target.value)}
              />
              <button
                onClick={async () => {
                  const { error } = await (
                    await auth()
                  ).signInWithOtp({ email });
                  respond(
                    error?.message || "Check your email for a sign-in link.",
                  );
                }}
              >
                Email sign-in link
              </button>
              <button
                onClick={async () => {
                  const { error } = await (
                    await auth()
                  ).signInWithOAuth({ provider: "google" });
                  if (error) respond(error.message);
                }}
              >
                Continue with Google
              </button>
              <button
                onClick={async () => {
                  await (await auth()).signOut();
                  toggle(false);
                }}
              >
                Sign out
              </button>
            </>
          )}
        </details>
      )}
      {!step && (
        <>
          {gaps?.n > 0 && !guided && (
            <div className="hint">
              <b>
                {gaps.n} empty cells in {gaps.column}
              </b>
              <p>
                If a result is truly missing, it’s fine to leave it empty. You
                can also remove those rows.
              </p>
              <button
                onClick={() =>
                  save({
                    action: "Drop blank rows",
                    column: gaps.column,
                    value: "",
                  })
                }
              >
                See the rows <ChevronRight size={14} />
              </button>
            </div>
          )}
          <h3>Pick something to do</h3>
          {ideas.map(([label, t]) => (
            <button
              className="suggest"
              disabled={busy}
              key={t}
              onClick={() => ask(t)}
            >
              {label}
              <ChevronRight size={15} />
            </button>
          ))}
        </>
      )}
      {!step && <h3>Or type a request</h3>}
      {!step && (
        <div className="compose">
          <textarea
            maxLength={1500}
            value={text}
            placeholder="Example: remove repeated rows"
            aria-label="Type a request"
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !busy) {
                e.preventDefault();
                ask(text);
              }
            }}
          />
          <div className="flex">
            <small>
              <LockKeyhole size={12} /> {cloud ? "Cloud" : "Local"}
            </small>
            <button
              className="primary spacer"
              aria-label="Ask Numa"
              disabled={busy || !text.trim()}
              onClick={() => ask(text)}
            >
              <ArrowUp size={17} />
            </button>
          </div>
        </div>
      )}
      {reply && <p aria-live="polite">{reply}</p>}
      {!step ? (
        <button
          className="full"
          onClick={() =>
            save({ action: "Trim whitespace", column: "", value: "" })
          }
        >
          Choose from all cleaning steps
        </button>
      ) : (
        <>
          <h3 ref={change} tabIndex={-1}>
            Check this change
          </h3>
          <Select
            label="Cleaning step"
            value={step.action}
            list={cleaning}
            onChange={(v) => save({ ...step, action: v as Step["action"] })}
          />
          {meaning[step.action] && <p>{meaning[step.action]}</p>}
          {!globalOps.includes(step.action) && (
            <Select
              label="Which column?"
              value={step.column}
              list={fields}
              empty="Choose a column"
              onChange={(column) => save({ ...step, column })}
            />
          )}
          {step.action === "Convert units" && (
            <Select
              label="Convert into"
              value={step.value}
              list={fields.filter((f) => f !== step.column)}
              empty="Choose a column"
              onChange={(value) => save({ ...step, value })}
            />
          )}
          {["Fill blanks", "Filter equals", "Mark missing"].includes(
            step.action,
          ) && (
            <label>
              {step.action === "Mark missing" ? "Code for no result" : "Value"}
              <input
                value={step.value}
                onChange={(e) => save({ ...step, value: e.target.value })}
              />
            </label>
          )}
          {step.action === "Remove exact duplicates" && (
            <p>
              Compare all data fields across sources, ignoring provenance.
              Identical replicates may be real. Keep the first in input order.
            </p>
          )}
          {problem && <p>{problem}</p>}
          {preview && (
            <>
              <h3>
                {preview.length === rows.length
                  ? changes.length + " rows will change"
                  : rows.length - preview.length + " rows will be removed"}
              </h3>
              <small>
                {rows.length} rows now, {preview.length} after. You can undo
                this in History.
              </small>
              {changes.slice(0, 4).map((r) => {
                const next = after.get(id(r)),
                  c = fields.find(
                    (f) => next && (r[f] ?? "") !== (next[f] ?? ""),
                  );
                return (
                  <p key={id(r)}>
                    {r[origin].split(" · ")[0]}, row {r[line]}:{" "}
                    {c && next
                      ? step.action === "Convert units"
                        ? r[step.column] + " → " + next[step.value]
                        : c +
                          " “" +
                          (r[c] || "empty") +
                          "” → “" +
                          (next[c] || "empty") +
                          "”"
                      : "removed"}
                  </p>
                );
              })}
              {step.action.startsWith("Sort") && (
                <p>
                  First values:{" "}
                  {preview
                    .slice(0, 4)
                    .map((r) => r[step.column])
                    .join(", ")}
                </p>
              )}
              <button
                disabled={!preview.length || busy}
                className="primary full"
                onClick={() => {
                  apply(step, preview!);
                  write("");
                  respond(
                    "Applied. Restore an earlier version from History at any time.",
                  );
                }}
              >
                Apply this change
              </button>
            </>
          )}
          <button className="full" onClick={() => save(null)}>
            Cancel
          </button>
        </>
      )}
    </aside>
  );
}
