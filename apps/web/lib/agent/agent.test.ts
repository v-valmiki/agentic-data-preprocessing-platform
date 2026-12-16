import { afterEach, describe, expect, it, vi } from "vitest";
import { num, transform, type Row, type Step } from "../lab";
import { a1c, cleanDemo, demo, glucose, problems } from "../sample";
import { calculate } from "../formula";
import { findProblems, previewSteps } from "./findings";
import { execute } from "./execute";
import { Agent, type Memory } from "./graph";
import { mentioned } from "./rules";

const raw = () => demo().versions[0].rows;
const clean = () => cleanDemo().versions.at(-1)!.rows;
function workspace(start: Row[], memory?: Memory) {
  const table = { rows: start, versions: 1 };
  const agent = new Agent(
    {
      rows: () => table.rows,
      version: () => table.versions,
      apply: (changes) => {
        table.rows = changes.at(-1)!.rows;
        table.versions += changes.length;
      },
    },
    () => {},
    memory,
  );
  return { agent, table };
}
const used = (a: Agent) =>
  a.run!.spans.filter((s) => s.node !== "think").map((s) => s.name);

describe("problem finder", () => {
  it("finds all five planted faults and the fixes repair the study", () => {
    const steps = findProblems(raw()).flatMap((f) => f.fix ?? []);
    expect(steps).toHaveLength(5);
    const done = previewSteps(raw(), steps);
    expect(done.every((c) => !c.error)).toBe(true);
    const rows = done.at(-1)!.rows;
    expect(rows).toHaveLength(84);
    expect(problems.every((p) => p.open(rows) === 0)).toBe(true);
  });
  it("suggests no fix for a clean table and never offers to fill blanks", () => {
    const found = findProblems(clean());
    expect(found.flatMap((f) => f.fix ?? [])).toEqual([]);
    expect(found.some((f) => /empty cells/.test(f.title))).toBe(true);
  });
  it("marks a code as missing before converting units", () => {
    const rows: Row[] = [
      { "Load (kN)": "1" },
      { "Load (kN)": "2" },
      { "Load (N)": "-999" },
      { "Load (N)": "4000" },
    ].map((r) => ({ "Load (kN)": "", "Load (N)": "", ...r }));
    const steps = findProblems(rows).flatMap((f) => f.fix ?? []);
    const out = previewSteps(rows, steps).at(-1)!.rows;
    expect(out.map((r) => r["Load (kN)"] ?? "")).toEqual(["1", "2", "", "4"]);
  });
  it("leaves detection limits to a person and joins spelling variants", () => {
    const rows: Row[] = ["West", "West", "west", "East"].map((Site, i) => ({
      Site,
      Lead: i === 3 ? "<0.1" : String(i + 1),
    }));
    const found = findProblems(rows);
    expect(found.find((f) => /Detection/.test(f.title))?.fix).toBeUndefined();
    expect(found.find((f) => f.fix?.action === "Replace value")?.fix).toEqual({
      action: "Replace value",
      column: "Site",
      value: "west",
      to: "West",
    });
  });
});

describe("new operations", () => {
  const rows: Row[] = [
    { "Mass (g)": "10", "Volume (mL)": "4" },
    { "Mass (g)": "3", "Volume (mL)": "" },
  ];
  const run = (s: Partial<Step>) =>
    transform(rows, { column: "Mass (g)", value: "", ...s } as Step);
  it("calculates without evaluating code", () => {
    const out = run({
      action: "Calculate column",
      column: "Density",
      value: "[Mass (g)] / [Volume (mL)]",
    });
    expect(out.map((r) => r.Density)).toEqual(["2.5", ""]);
    const value = (s: string) => calculate(s, ["a"])(() => 3);
    expect(value("2 + [a] * 2 ^ 2 - -1")).toBe(15);
    expect(value("sqrt(([a] + 1) * 4)")).toBe(4);
    expect(
      calculate("28.7 * A1C (%) - 46.7", [a1c, "A1C"])(() => 10),
    ).toBeCloseTo(240.3);
    for (const bad of ["alert(1)", "[b]", "1 +", "a.b", "(1", "1 2"])
      expect(() => value(bad)).toThrow();
  });
  it("won't relabel a unit or remove everything", () => {
    expect(() => run({ action: "Rename column", value: "Mass (kg)" })).toThrow(
      /Convert units/,
    );
    expect(
      run({ action: "Rename column", value: "Weight (g)" })[0]["Weight (g)"],
    ).toBe("10");
    expect(run({ action: "Keep rows where", value: ">= 5" })).toHaveLength(1);
    expect(
      previewSteps(rows, [
        { action: "Keep rows where", column: "Mass (g)", value: "> 99" },
      ])[0].error,
    ).toMatch(/every row/);
  });
});

describe("tools", () => {
  it("accepts a column without its unit and names the choices otherwise", async () => {
    const o = await execute(
      "summarize",
      { measure: "a1c", group: "site" },
      clean(),
      1,
    );
    expect((o.result.groups as unknown[]).length).toBe(3);
    await expect(
      execute("summarize", { measure: "Weight" }, clean(), 1),
    ).rejects.toThrow(/Age/);
  });
  it("reads columns from a sentence in order", () => {
    expect(
      mentioned("predict A1C from glucose by site", ["Site", glucose, a1c]),
    ).toEqual([a1c, glucose, "Site"]);
  });
});

describe("agent loop", () => {
  it("plans, waits for approval, checks its work and carries on", async () => {
    const { agent, table } = workspace(raw());
    await agent.send("Clean this up, then predict A1C from glucose");
    expect(agent.run!.status).toBe("waiting");
    expect(table.rows).toHaveLength(89);
    const plan = agent.waiting!.plan!;
    expect(plan.steps).toHaveLength(5);
    await agent.reply({ kind: "plan", approved: plan.steps });
    expect(agent.run!.status).toBe("done");
    expect(table).toMatchObject({ versions: 6 });
    expect(table.rows).toHaveLength(84);
    expect(used(agent)).toEqual([
      "look_at_table",
      "find_problems",
      "propose_changes",
      "find_problems",
      "test_prediction",
    ]);
    expect(agent.run!.spans.at(-1)!.text).toMatch(/84 rows.*0\.26/);
    expect(agent.run!.spans.every((s) => s.end)).toBe(true);
  });
  it("applies only the approved steps and nothing when declined", async () => {
    const { agent, table } = workspace(raw());
    await agent.send("clean this up");
    await agent.reply({ kind: "plan", approved: [] });
    expect(table).toMatchObject({ versions: 1 });
    await agent.send("clean this up");
    await agent.reply({
      kind: "plan",
      approved: agent.waiting!.plan!.steps.slice(0, 1),
    });
    expect(table).toMatchObject({ versions: 2 });
  });
  it("asks when a request is unclear, then uses the answer", async () => {
    const { agent } = workspace(clean());
    await agent.send("compare the average by site");
    expect(agent.waiting!.question!.options).toContain(a1c);
    await agent.send("A1C");
    expect(used(agent)).toEqual(["ask_user", "summarize", "draw_chart"]);
  });
  it("turns a compound request into one ordered plan", async () => {
    const { agent } = workspace(clean());
    await agent.send(
      "rename Site to Hospital, keep Age >= 40 and remove repeated rows",
    );
    expect(agent.waiting!.plan!.steps).toEqual([
      { action: "Rename column", column: "Site", value: "Hospital" },
      { action: "Keep rows where", column: "Age", value: ">= 40" },
      { action: "Remove exact duplicates", column: "", value: "" },
    ]);
  });
  it("reads which column predicts which", async () => {
    const { agent } = workspace(clean());
    for (const text of [
      "can glucose predict A1C?",
      "predict A1C from glucose",
    ]) {
      await agent.send(text);
      expect(agent.run!.spans[1].input).toMatchObject({ x: glucose, y: a1c });
    }
  });
  it("resumes a waiting plan after a reload", async () => {
    const first = workspace(raw());
    await first.agent.send("clean this up");
    const memory = JSON.parse(JSON.stringify(first.agent.memory()));
    const second = workspace(raw(), memory);
    await second.agent.reply({
      kind: "plan",
      approved: second.agent.waiting!.plan!.steps,
    });
    expect(second.agent.run!.status).toBe("done");
    expect(second.table.rows).toHaveLength(84);
  });
  it("keeps working after a run is stopped while waiting", async () => {
    const { agent } = workspace(raw());
    await agent.send("clean this up");
    agent.stop();
    expect(agent.run!.status).toBe("stopped");
    await agent.send("what is wrong with this table?");
    expect(agent.run!.status).toBe("done");
  });
});

describe("agent with a model", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("streams text, recovers from a tool error and reports tool timings", async () => {
    const bodies: {
      messages: { role: string; text: string }[];
      spans: object[];
    }[] = [];
    const replies = [
      {
        text: "",
        calls: [
          { id: "1", name: "summarize", args: { measure: "Weight" } },
          { id: "2", name: "look_at_table", args: {} },
        ],
      },
      {
        text: "",
        calls: [{ id: "3", name: "summarize", args: { measure: a1c } }],
      },
      { text: "The average is 7.5.", calls: [] },
    ];
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
      if (!init)
        return Response.json({
          ready: true,
          access: "open",
          model: "test",
          tracing: false,
        });
      bodies.push(JSON.parse(init.body as string));
      const done = { role: "assistant", ...replies[bodies.length - 1] };
      return new Response(
        (done.text ? JSON.stringify({ delta: done.text }) + "\n" : "") +
          JSON.stringify({ done, tokens: { input: 5, output: 2 } }) +
          "\n",
      );
    });
    const { agent, table } = workspace(clean());
    await agent.connect();
    await agent.send("What is the average A1C?");
    expect(agent.run).toMatchObject({ status: "done", planner: "test" });
    expect(agent.run!.spans.at(-1)!.text).toBe("The average is 7.5.");
    expect(bodies[1].messages.at(-2)!.text).toMatch(/no column named/);
    expect(bodies[1].spans).toHaveLength(2);
    expect(bodies[2].spans).toHaveLength(1);
    expect(num(table.rows[0][a1c])).toBeGreaterThan(0);
  });
  it("sends a broken plan back to the model before anyone sees it", async () => {
    const steps = (value: string) => [
      { action: "Convert units", column: "Glucose (mmol/L)", value },
      { action: "Mark missing", column: value ? a1c : "Nope", value: "NA" },
      { action: "Mark missing", column: a1c, value: -999 },
      { action: "Trim whitespace", column: "Site", value: null },
      { action: "Trim whitespace", column: null, value: null },
    ];
    let n = 0;
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
      if (!init)
        return Response.json({ ready: true, access: "open", model: "test" });
      const args = { reason: "Fix", steps: steps(n++ ? "the other unit" : "") };
      return new Response(
        JSON.stringify({
          done: {
            role: "assistant",
            text: "",
            calls: [{ id: "p" + n, name: "propose_changes", args }],
          },
        }) + "\n",
      );
    });
    const { agent } = workspace(raw());
    await agent.connect();
    await agent.send("fix units");
    expect(n).toBe(2);
    expect(agent.waiting!.plan!.steps[0].value).toBe(glucose);
    expect(agent.waiting!.plan!.steps).toHaveLength(4);
    expect(agent.run!.spans[1].label).toMatch(/sent it back/);
  });
  it("asks again when the model returns nothing, then says so", async () => {
    let texts = ["", "The average is 7.5."];
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) =>
      init
        ? new Response(
            JSON.stringify({
              done: { role: "assistant", text: texts.shift() ?? "", calls: [] },
            }) + "\n",
          )
        : Response.json({ ready: true, access: "open", model: "test" }),
    );
    const { agent } = workspace(clean());
    await agent.connect();
    await agent.send("average?");
    expect(agent.run!.spans.at(-1)!.text).toBe("The average is 7.5.");
    texts = [];
    await agent.send("average?");
    expect(agent.run!.status).toBe("done");
    expect(agent.run!.spans.at(-1)!.text).toMatch(/empty answer/);
  });
  it("shows a failure and stays usable", async () => {
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) =>
      init
        ? Response.json({ error: "Try again in a minute." }, { status: 429 })
        : Response.json({ ready: true, access: "open", model: "test" }),
    );
    const { agent } = workspace(clean());
    await agent.connect();
    await agent.send("hello");
    expect(agent.run).toMatchObject({
      status: "failed",
      error: "Try again in a minute.",
    });
    agent.local = true;
    await agent.send("chart A1C against glucose");
    expect(agent.run!.status).toBe("done");
  });
});
