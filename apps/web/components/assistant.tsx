import { useState } from "react";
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
type Props = {
  rows: Row[];
  close: () => void;
  go: (s: Step) => void;
  apply: (s: Step, rows: Row[]) => void;
  save: (s: Step | null) => void;
  pending?: Step | null;
};
export function Assistant({ rows, close, go, apply, save, pending }: Props) {
  const [text, write] = useState(""),
    [reply, respond] = useState(""),
    [cloud, toggle] = useState(false),
    [busy, wait] = useState(false),
    [email, enter] = useState("");
  const step = pending,
    fields = keys(rows).filter(
      (h) => ![line, origin, "Lookup file", "Lookup record"].includes(h),
    );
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
    <aside>
      <div className="flex">
        <Sparkles className="accent" size={19} />
        <h2>Numa assistant</h2>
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
          ? "Cloud planner receives your prompt and column names. Omit sensitive information."
          : "Local commands · Your data stays in this browser."}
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
          {gaps?.n > 0 && (
            <div className="hint">
              <b>
                {gaps.n} blanks in {gaps.column}
              </b>
              <p>
                Check whether these are missing readings or fields absent from a
                source.
              </p>
              <button
                onClick={() =>
                  save({
                    action: "Fill blanks",
                    column: gaps.column,
                    value: "",
                  })
                }
              >
                Review blanks <ChevronRight size={14} />
              </button>
            </div>
          )}
          <h3>What would you like to do?</h3>
          {[
            "Explain trends",
            "Compare groups",
            "Remove exact duplicates",
            "Fit a model",
            "Simulate the mean",
          ].map((t) => (
            <button
              className="suggest"
              disabled={busy}
              key={t}
              onClick={() => ask(t)}
            >
              {t}
              <ChevronRight size={15} />
            </button>
          ))}
        </>
      )}
      <div className="compose">
        <textarea
          maxLength={1500}
          value={text}
          placeholder="Ask about this dataset…"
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
      {reply && <p aria-live="polite">{reply}</p>}
      {!step ? (
        <button
          className="full"
          onClick={() =>
            save({ action: "Trim whitespace", column: "", value: "" })
          }
        >
          Choose a cleaning step
        </button>
      ) : (
        <>
          <h3>Review change</h3>
          <Select
            label="Operation"
            value={step.action}
            list={cleaning}
            onChange={(v) => save({ ...step, action: v as Step["action"] })}
          />
          {!globalOps.includes(step.action) && (
            <Select
              label="Which column?"
              value={step.column}
              list={fields}
              empty="Choose a field"
              onChange={(column) => save({ ...step, column })}
            />
          )}
          {step.action === "Convert units" && (
            <Select
              label="Convert into"
              value={step.value}
              list={fields.filter((f) => f !== step.column)}
              empty="Choose a field"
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
          {step.action === "Convert units" && (
            <p>
              Multiply each reading into the target unit, then remove the old
              column.
            </p>
          )}
          {step.action === "Mark missing" && (
            <p>Blank out this code. The rest of each row stays as it is.</p>
          )}
          {step.action === "Drop blank rows" && (
            <p>
              Remove records with a blank in this field. Zero and text codes are
              preserved.
            </p>
          )}
          {problem && <p>{problem}</p>}
          {preview && (
            <>
              <h3>
                {rows.length} → {preview.length} rows
              </h3>
              <small>
                {changes.length} changed or removed · Version retained
              </small>
              {changes.slice(0, 4).map((r) => {
                const next = after.get(id(r)),
                  c = fields.find((f) => next && (r[f] ?? "") !== (next[f] ?? ""));
                return (
                  <p key={id(r)}>
                    {r[origin]} #{r[line]} ·{" "}
                    {c && next
                      ? step.action === "Convert units"
                        ? r[step.column] + " → " + next[step.value]
                        : c +
                          " “" +
                          (r[c] || "blank") +
                          "” → “" +
                          (next[c] || "blank") +
                          "”"
                      : "Remove row"}
                  </p>
                );
              })}
              {step.action.startsWith("Sort") && (
                <p>
                  First values ·{" "}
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
                Apply to {rows.length} rows
              </button>
            </>
          )}
          <button className="full" onClick={() => save(null)}>
            Discard proposal
          </button>
        </>
      )}
    </aside>
  );
}
