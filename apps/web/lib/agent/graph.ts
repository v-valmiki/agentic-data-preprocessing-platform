import {
  AIMessage,
  HumanMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import {
  Annotation,
  END,
  MemorySaver,
  START,
  StateGraph,
  messagesStateReducer,
} from "@langchain/langgraph/web";
import { columns, dataFields, type Row, type Step } from "../lab";
import { execute, resolve, type Artifact } from "./execute";
import { conversion, unit } from "../units";
import { ownHeaders } from "./connection";
import type { Connection } from "./providers";
import { previewSteps } from "./findings";
import { decide } from "./rules";
import {
  needsPerson,
  tools,
  type Status,
  type ToolName,
  type Wire,
} from "./tools";

export const rulesName = "Built-in rules";
export type Answer =
  | { kind: "plan"; approved: Step[]; feedback?: string }
  | { kind: "reply"; text: string };
export type Span = {
  id: string;
  node: "think" | "act" | "review";
  name: string;
  label: string;
  start: number;
  end?: number;
  input?: unknown;
  output?: unknown;
  note?: string;
  text?: string;
  error?: string;
  tokens?: { input: number; output: number };
  artifact?: Artifact;
  // Review steps stay open while the graph waits for a person.
  plan?: { reason: string; steps: Step[] };
  question?: { text: string; options: string[] };
  answer?: Answer;
};
export type Run = {
  id: string;
  request: string;
  at: number;
  ms?: number;
  planner: string;
  status: "working" | "waiting" | "done" | "stopped" | "failed";
  spans: Span[];
  error?: string;
  traceId?: string;
};
export type Memory = {
  session: string;
  messages: Wire["messages"];
  runs: Run[];
};
export type Host = {
  rows: () => Row[];
  version: () => number;
  apply: (changes: { step: Step; rows: Row[] }[]) => void;
  token?: () => Promise<string>;
};
// Each thought can cost a request, so a run can't go on forever.
const limit = 14;
const State = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  thoughts: Annotation<number>({ reducer: (_, n) => n, default: () => 0 }),
});

function unanswered(messages: BaseMessage[]) {
  const i = messages.findLastIndex((m) => m.getType() === "ai");
  if (i < 0) return [];
  const done = new Set(
    messages.slice(i + 1).map((m) => (m as ToolMessage).tool_call_id),
  );
  return ((messages[i] as AIMessage).tool_calls ?? []).filter(
    (c) => !done.has(c.id!),
  );
}
type Call = NonNullable<AIMessage["tool_calls"]>[number];
// Turns a model's plan into steps that match the table, or says what is wrong.
function readPlan(call: Call, rows: Row[]) {
  // Models often send a code such as -999 as a number.
  const args = JSON.parse(JSON.stringify(call.args), (k, v) =>
    typeof v === "number" && ["column", "value", "to"].includes(k)
      ? String(v)
      : v,
  );
  const a = tools.propose_changes.schema.safeParse(args);
  if (!a.success)
    return {
      reason: "",
      steps: [],
      problems: a.error.issues
        .slice(0, 4)
        .map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  const fields = dataFields(rows);
  const near = (name: string) => {
    try {
      return resolve(name, fields);
    } catch {
      return name;
    }
  };
  const read = a.data.steps.map(({ action, column, value, to }) => {
    const s = {
      action,
      column: column ?? "",
      value: value ?? "",
      ...(to && { to }),
    } as Step;
    // These two always cover the whole table.
    if (action === "Trim whitespace" || action === "Remove exact duplicates")
      s.column = s.value = "";
    else if (action !== "Calculate column") s.column = near(s.column);
    if (action === "Convert units") {
      s.value = near(s.value);
      if (!fields.includes(s.value)) {
        const targets = fields.filter((f) => {
          try {
            return (
              unit(f)?.field === unit(s.column)?.field &&
              conversion(s.column, f)
            );
          } catch {
            return false;
          }
        });
        if (targets.length === 1) s.value = targets[0];
      }
    }
    return s;
  });
  // Small models repeat themselves. Once is enough.
  const seen = new Set<string>();
  const steps = read.filter((s) => {
    const key = JSON.stringify(s);
    return !seen.has(key) && seen.add(key);
  });
  const problems = previewSteps(rows, steps).flatMap((c, i) =>
    c.error ? [`Step ${i + 1} (${c.step.action}): ${c.error}`] : [],
  );
  return { reason: a.data.reason, steps, problems };
}
// A broken plan goes back to the planner, but only twice in one request.
function sendBack(messages: BaseMessage[], call: Call, rows: Row[]) {
  if (call.name !== "propose_changes") return null;
  const { problems } = readPlan(call, rows);
  if (!problems.length) return null;
  const turn = messages.slice(
    messages.findLastIndex((m) => m.getType() === "human"),
  );
  return turn.filter((m) => plain(m).includes(returned)).length < 2
    ? problems
    : null;
}
const returned = "Not shown to the user yet. Fix these steps";
function route(messages: BaseMessage[], rows: Row[]) {
  const calls = unanswered(messages);
  if (calls.some((c) => !needsPerson(c.name) || sendBack(messages, c, rows)))
    return "act";
  if (calls.length) return "review";
  return messages.at(-1)?.getType() === "ai" ? END : "think";
}
const plain = (m: BaseMessage) =>
  typeof m.content === "string" ? m.content : "";
function toWire(messages: BaseMessage[]): Wire["messages"] {
  return messages.map((m) => {
    const text = plain(m);
    if (m.getType() === "human") return { role: "user", text };
    if (m.getType() === "tool") {
      const t = m as ToolMessage;
      return { role: "tool", id: t.tool_call_id, name: t.name ?? "", text };
    }
    return {
      role: "assistant",
      text,
      calls: ((m as AIMessage).tool_calls ?? []).map((c) => ({
        id: c.id!,
        name: c.name,
        args: c.args,
      })),
    };
  });
}
function fromWire(messages: Wire["messages"]): BaseMessage[] {
  return messages.map((m) =>
    m.role === "user"
      ? new HumanMessage(m.text)
      : m.role === "tool"
        ? new ToolMessage({ content: m.text, tool_call_id: m.id, name: m.name })
        : new AIMessage({
            content: m.text,
            tool_calls: m.calls.map((c) => ({
              ...c,
              type: "tool_call" as const,
            })),
          }),
  );
}
// Whole turns only, because a tool result without its request is rejected.
function recent(messages: Wire["messages"]) {
  const turns = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return messages.slice(
    turns.find((i) => messages.length - i <= 50) ?? turns.at(-1) ?? 0,
  );
}
function clip(v: unknown) {
  const s = JSON.stringify(v);
  return s.length > 8000 ? s.slice(0, 8000) + "… (cut)" : s;
}
const explain = (e: unknown) =>
  e instanceof Error && e.name !== "ZodError"
    ? e.message
    : "Those inputs don’t fit this tool.";

export class Agent {
  runs: Run[];
  session: string;
  status: Status | null = null;
  // A person can choose the built-in rules even when a model is connected.
  local = false;
  // The visitor's own model, if they connected one.
  own: Connection | null = null;
  private history: Wire["messages"];
  private thread = "";
  private answer: Answer | null = null;
  private stopper = new AbortController();
  private parent: Wire["trace"];
  private unsent: Wire["spans"] = [];
  private graph;

  constructor(
    private host: Host,
    private changed: (save: boolean) => void,
    memory?: Memory,
  ) {
    this.session = memory?.session ?? crypto.randomUUID();
    this.history = memory?.messages ?? [];
    this.runs = structuredClone(memory?.runs ?? []);
    const next = (s: typeof State.State) => route(s.messages, host.rows());
    this.graph = new StateGraph(State)
      .addNode("think", (s) => this.think(s.messages, s.thoughts))
      .addNode("act", (s) => this.act(s.messages))
      .addNode("review", (s) => this.review(s.messages))
      .addConditionalEdges(START, next, ["think", "act", "review", END])
      .addConditionalEdges("think", next, ["think", "act", "review", END])
      .addConditionalEdges("act", next, ["think", "act", "review", END])
      .addConditionalEdges("review", next, ["think", "act", "review", END])
      .compile({
        checkpointer: new MemorySaver(),
        interruptBefore: ["review"],
      });
  }
  get run() {
    return this.runs.at(-1);
  }
  get busy() {
    return this.run?.status === "working";
  }
  get waiting() {
    return this.run?.status === "waiting"
      ? this.run.spans.find((s) => s.node === "review" && !s.end)
      : undefined;
  }
  get usesModel() {
    return !this.local && !!(this.own || this.status?.ready);
  }
  useRules(on: boolean) {
    this.local = on;
  }
  get modelName() {
    return this.own?.model ?? this.status?.model ?? "";
  }
  useOwn(own: Connection | null) {
    this.own = own;
    this.local = false;
    this.changed(false);
  }
  memory(): Memory {
    return {
      session: this.session,
      messages: recent(this.history),
      // Older runs are dropped so saved workflows stay small.
      runs: structuredClone(this.runs.slice(-20)),
    };
  }
  async connect() {
    try {
      const res = await fetch("/api/agent");
      this.status = res.ok ? await res.json() : null;
    } catch {
      this.status = null;
    }
    this.changed(false);
  }
  async send(text: string) {
    const request = text.trim().slice(0, 2000);
    if (!request || this.busy) return;
    const open = this.waiting;
    if (open)
      return this.reply(
        open.plan
          ? { kind: "plan", approved: [], feedback: request }
          : { kind: "reply", text: request },
      );
    this.runs.push({
      id: crypto.randomUUID(),
      request,
      at: Date.now(),
      planner: this.usesModel ? this.modelName : rulesName,
      status: "working",
      spans: [],
    });
    this.parent = undefined;
    this.unsent = [];
    this.thread = crypto.randomUUID();
    await this.drive({
      messages: [...fromWire(recent(this.history)), new HumanMessage(request)],
      thoughts: 0,
    });
  }
  async reply(answer: Answer) {
    if (!this.waiting) return;
    this.answer = answer;
    this.run!.status = "working";
    if (!this.thread) {
      // Reopened after a reload, so rebuild the paused graph from its messages.
      this.thread = crypto.randomUUID();
      await this.graph.invoke(
        { messages: fromWire(this.history), thoughts: 0 },
        { configurable: { thread_id: this.thread } },
      );
    }
    await this.drive(null);
  }
  stop() {
    const run = this.run;
    if (!run || !["working", "waiting"].includes(run.status)) return;
    this.stopper.abort();
    this.finish(run, "stopped");
  }
  private finish(run: Run, status: Run["status"], error?: string) {
    run.status = status;
    run.error = error;
    if (status !== "waiting")
      for (const s of run.spans) if (!s.end) s.end = Date.now();
    // Time spent waiting for a person isn't the agent's.
    run.ms = run.spans.reduce(
      (sum, s) =>
        s.node === "review" ? sum : sum + (s.end ?? Date.now()) - s.start,
      0,
    );
    if (status === "stopped" || status === "failed") {
      // Drop a half-finished turn, or the next request would be rejected.
      const at = this.history.findLastIndex((m) => m.role === "user"),
        turn = this.history.slice(Math.max(0, at)),
        told = new Set(turn.flatMap((m) => (m.role === "tool" ? m.id : [])));
      if (
        turn.some(
          (m) => m.role === "assistant" && m.calls.some((c) => !told.has(c.id)),
        )
      )
        this.history = this.history.slice(0, Math.max(0, at));
    }
    this.changed(true);
  }
  private async drive(input: typeof State.Update | null) {
    const run = this.run!,
      stopper = new AbortController();
    this.stopper = stopper;
    this.changed(false);
    const config = {
      configurable: { thread_id: this.thread },
      recursionLimit: 60,
      signal: stopper.signal,
    };
    try {
      const updates = await this.graph.stream(input, {
        ...config,
        streamMode: "values",
      });
      for await (const state of updates) {
        if (stopper.signal.aborted) return;
        // A pause is announced by an update that carries no messages.
        if (state.messages) this.history = toWire(state.messages);
      }
      if (stopper.signal.aborted) return;
      const state = await this.graph.getState(config);
      if (state.next.includes("review")) {
        this.pause(state.values.messages);
        this.finish(run, "waiting");
      } else this.finish(run, "done");
    } catch (e) {
      if (!stopper.signal.aborted)
        this.finish(
          run,
          "failed",
          e instanceof Error ? e.message : "The agent stopped unexpectedly.",
        );
    }
  }
  private open(span: Omit<Span, "id" | "start">) {
    const full: Span = { ...span, id: crypto.randomUUID(), start: Date.now() };
    this.run!.spans.push(full);
    this.changed(false);
    return full;
  }
  private close(span: Span, more: Partial<Span>) {
    Object.assign(span, more, { end: Date.now() });
    this.changed(false);
  }

  // Think: choose the next move.
  private async think(messages: BaseMessage[], thoughts: number) {
    const signal = this.stopper.signal,
      span = this.open({ node: "think", name: "think", label: "Thinking" });
    try {
      const ask = () => this.model(messages, span, thoughts >= limit, signal),
        empty = (m: AIMessage) => !m.tool_calls?.length && !plain(m).trim();
      let reply =
        this.run!.planner === rulesName ? this.rules(messages) : await ask();
      // Free models sometimes return nothing, so ask once more.
      if (empty(reply)) reply = await ask();
      if (empty(reply))
        reply = new AIMessage(
          messages.at(-1)?.getType() === "tool"
            ? "The steps above finished, but the AI model didn’t write an answer. Ask again, or choose another model below."
            : "The AI model returned an empty answer. Ask again, or choose another model below.",
        );
      signal.throwIfAborted();
      const text = plain(reply).trim(),
        calls = reply.tool_calls ?? [];
      this.close(span, {
        text,
        label: calls.length ? "Chose the next step" : "Wrote the answer",
        note: calls.map((c) => c.name.replaceAll("_", " ")).join(", "),
        output: calls.length
          ? calls.map((c) => ({ tool: c.name, inputs: c.args }))
          : text,
      });
      return { messages: [reply], thoughts: thoughts + 1 };
    } catch (e) {
      if (!signal.aborted) this.close(span, { error: explain(e) });
      throw e;
    }
  }
  private rules(messages: BaseMessage[]) {
    const last = messages.findLastIndex((m) => m.getType() === "human"),
      results = messages
        .slice(last + 1)
        .filter((m) => m.getType() === "tool")
        .map((m) => {
          try {
            return JSON.parse(plain(m));
          } catch {
            return {};
          }
        }),
      move = decide(plain(messages[last]), results, this.host.rows());
    return move.call
      ? new AIMessage({
          content: "",
          tool_calls: [
            { ...move.call, id: crypto.randomUUID(), type: "tool_call" },
          ],
        })
      : new AIMessage(move.text);
  }
  private async model(
    messages: BaseMessage[],
    span: Span,
    last: boolean,
    signal: AbortSignal,
  ) {
    const rows = this.host.rows(),
      fields = dataFields(rows),
      sent = this.unsent.slice(-20);
    const body: Wire = {
      session: this.session,
      rows: rows.length,
      columns: columns(rows)
        .filter((c) => fields.includes(c.name))
        .map((c) => ({
          name: c.name,
          type: c.numeric ? "number" : c.date ? "date" : "text",
        })),
      messages: recent(toWire(messages)),
      trace: this.parent,
      spans: sent,
    };
    const own = this.own,
      token = own ? "" : await this.host.token?.();
    const res = await fetch("/api/agent" + (last ? "?last=1" : ""), {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: "Bearer " + token }),
        ...(own && { ...ownHeaders(own), "X-Numa-Model": own.model }),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) {
      const problem = await res.json().catch(() => null);
      throw Error(problem?.error ?? "The AI model didn’t answer. Try again.");
    }
    this.unsent = [];
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      reply: AIMessage | null = null;
    for (;;) {
      const { done, value } = await reader.read();
      buffer += value ?? "";
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const l of lines) {
        if (!l.trim()) continue;
        const part = JSON.parse(l);
        if (part.error) throw Error(part.error);
        if (part.delta) {
          span.text = (span.text ?? "") + part.delta;
          this.changed(false);
        }
        if (part.done) {
          if (part.trace) {
            this.parent = part.trace;
            this.run!.traceId = part.trace.traceId;
          }
          span.tokens = part.tokens;
          reply = fromWire([part.done])[0] as AIMessage;
        }
      }
      if (done) break;
    }
    if (!reply) throw Error("The AI model’s answer was cut off. Try again.");
    return reply;
  }

  // Act: run the tools that only read the table.
  private async act(messages: BaseMessage[]) {
    const out: ToolMessage[] = [],
      signal = this.stopper.signal;
    for (const call of unanswered(messages)) {
      signal.throwIfAborted();
      const wrong = sendBack(messages, call, this.host.rows());
      if (wrong) {
        const span = this.open({
          node: "act",
          name: call.name,
          label: "Checked the plan and sent it back",
          input: call.args,
        });
        this.close(span, {
          note: wrong.join(" "),
          output: { problems: wrong },
        });
        out.push(
          new ToolMessage({
            content: clip({
              error: returned + " and propose again.",
              problems: wrong,
              columns: dataFields(this.host.rows()),
            }),
            tool_call_id: call.id!,
            name: call.name,
          }),
        );
        continue;
      }
      if (needsPerson(call.name)) continue;
      const span = this.open({
        node: "act",
        name: call.name,
        label: Object.hasOwn(tools, call.name)
          ? tools[call.name as ToolName].label
          : call.name,
        input: call.args,
      });
      let content: string;
      try {
        const o = await execute(
          call.name,
          call.args,
          this.host.rows(),
          this.host.version(),
        );
        content = clip({ note: o.note, ...o.result });
        this.close(span, {
          output: o.result,
          note: o.note,
          artifact: o.artifact,
        });
      } catch (e) {
        // The planner reads the error and can try something else.
        content = clip({ error: explain(e) });
        this.close(span, { error: explain(e) });
      }
      this.unsent.push({
        name: call.name.slice(0, 60),
        start: span.start,
        end: span.end!,
        ok: !span.error,
      });
      out.push(
        new ToolMessage({ content, tool_call_id: call.id!, name: call.name }),
      );
    }
    return { messages: out };
  }

  // Review: stop for a person, then carry on with the answer.
  private pause(messages: BaseMessage[]) {
    const call = unanswered(messages)[0],
      common = { node: "review" as const, name: call.name, input: call.args };
    if (call.name === "ask_user") {
      const a = tools.ask_user.schema.safeParse(call.args);
      this.open({
        ...common,
        label: "Waiting for your answer",
        question: {
          text: String(call.args.question ?? "What should I do?"),
          options: a.success ? a.data.options : [],
        },
      });
      return;
    }
    const { reason, steps } = readPlan(call, this.host.rows());
    this.open({
      ...common,
      label: "Waiting for your approval",
      plan: {
        reason: reason || "Numa couldn’t work out a plan that fits this table.",
        steps,
      },
    });
  }
  private review(messages: BaseMessage[]) {
    const call = unanswered(messages)[0],
      answer = this.answer,
      span = this.run!.spans.findLast((s) => s.node === "review" && !s.end);
    if (!answer || !span) throw Error("This step lost its answer. Ask again.");
    this.answer = null;
    let result: Record<string, unknown>;
    if (answer.kind === "plan") {
      const total = span.plan!.steps.length,
        changes = previewSteps(this.host.rows(), answer.approved),
        good = changes.filter((c) => !c.error),
        errors = changes.flatMap((c) => c.error ?? []);
      if (good.length) this.host.apply(good);
      result = {
        approved: good.length > 0,
        applied: good.length,
        rows_now: this.host.rows().length,
        ...(total > good.length && { not_applied: total - good.length }),
        ...(errors.length && { errors }),
        ...(answer.feedback && { feedback: answer.feedback }),
        ...(!total && { error: "The steps didn’t match the required format." }),
      };
      this.close(span, {
        answer,
        output: result,
        label: good.length
          ? `You approved ${good.length} of ${total}`
          : "You didn’t apply this",
      });
    } else {
      result = { answer: answer.text };
      this.close(span, { answer, output: result, label: "You answered" });
    }
    this.unsent.push({
      name: call.name,
      start: span.start,
      end: span.end!,
      ok: true,
    });
    return {
      messages: [
        new ToolMessage({
          content: clip(result),
          tool_call_id: call.id!,
          name: call.name,
        }),
      ],
    };
  }
}
