import { describe, it, expect } from "vitest";
import {
  source,
  combine,
  columns,
  localPlan,
  transform,
  origin,
  type Row,
} from "./lab";
import {
  a1c,
  cleanDemo,
  demo,
  exampleSources,
  glucose,
  glucoseWest,
  mean,
  problems,
} from "./sample";
import { fit, bootstrap, correlation } from "./statistics";
import { suggestUnits, conversion } from "./units";
import { readFile } from "./files";
const raw = demo().versions[0].rows;
const data = cleanDemo().versions.at(-1)!.rows;
const csv = (name: string, text: string) => new File([text], name);
describe("lab tables", () => {
  it("plants five faults that the listed steps fix in order", () => {
    expect(raw).toHaveLength(89);
    expect(problems.map((p) => p.open(raw))).toEqual([28, 11, 5, 3, 2]);
    expect(mean(raw, a1c)).toBeLessThan(0);
    let rows = raw;
    problems.forEach((p, i) => {
      rows = transform(rows, p.step);
      expect(p.open(rows)).toBe(0);
      // Each fix leaves the later faults for the reader to find.
      expect(problems.slice(i + 1).every((q) => q.open(rows) > 0)).toBe(true);
    });
    expect(rows).toEqual(data);
    expect(new Set(data.map((r) => r["Sample ID"])).size).toBe(84);
    expect(new Set(data.map((r) => r.Site)).size).toBe(3);
    expect(data.filter((r) => !r[a1c])).toHaveLength(7);
    expect(mean(data, a1c)).toBeGreaterThan(6);
    expect(mean(data, a1c)).toBeLessThan(9);
  });
  it("needs spaces trimmed before the repeated rows can be found", () => {
    const step = problems[2].step;
    expect(transform(raw, step)).toHaveLength(89);
    expect(transform(transform(raw, problems[1].step), step)).toHaveLength(84);
  });
  it("offers the same conversion while importing", () => {
    const files = exampleSources();
    const [{ index, h, target, factor }] = suggestUnits(files, []);
    expect([index, h, target]).toEqual([1, glucoseWest, glucose]);
    files[index].map[h] = target;
    files[index].scale[h] = String(factor);
    const byId = (rows: Row[]) =>
      rows.filter((r) => r[origin].startsWith("West")).map((r) => r[glucose]);
    expect(byId(combine(files, "Stack", "").rows)).toEqual(
      byId(transform(raw, problems[0].step)),
    );
    files[index].rows[0][h] = "edited";
    expect(exampleSources()[1].rows[0][h]).not.toBe("edited");
  });
  it("converts units only for a known substance and never overwrites", () => {
    expect(conversion("Glucose (mmol/L)", "Glucose (mg/dL)")).toBe(18.0156);
    expect(() => conversion("Urea (mmol/L)", "Urea (mg/dL)")).toThrow();
    const step = problems[0].step;
    const both: Row[] = [{ [glucoseWest]: "5", [glucose]: "90" }];
    expect(() => transform(both, step)).toThrow(/both columns/);
    const text: Row[] = [{ [glucoseWest]: "low", [glucose]: "" }];
    expect(() => transform(text, step)).toThrow(/Cannot convert/);
    expect(() => transform(raw, { ...step, value: "Age" })).toThrow(/compatible/);
  });
  it("understands cleaning requests in plain English", () => {
    const names = [glucose, glucoseWest, a1c];
    expect(
      localPlan("Convert Glucose (mmol/L) to Glucose (mg/dL)", names),
    ).toEqual(problems[0].step);
    expect(localPlan("treat -999 as missing in A1C (%)", names)).toEqual(
      problems[3].step,
    );
    expect(localPlan("remove rows with missing A1C (%)", names)?.action).toBe(
      "Drop blank rows",
    );
  });
  it("normalizes headers while retaining identifiers, provenance and censored text", async () => {
    const a = await readFile(csv("a.csv", "Sample_ID;Readout\n001;<0.1"));
    const b = await readFile(csv("b.jsonl", '{"Sample ID":"002","Readout":0}'));
    const { rows } = combine([...a, ...b], "Stack", "");
    expect(rows[0]["Sample ID"]).toBe("001");
    expect(rows[0].Readout).toBe("<0.1");
    expect(rows[1].Readout).toBe("0");
    expect(rows[1][origin]).toBe("b.jsonl");
    expect(columns(rows)[0].numeric).toBe(false);
  });
  it("skips an instrument preamble only on request", async () => {
    const [sheet] = await readFile(
      csv("run.txt", "Instrument X\n2026\nid|value\n01|0"),
      2,
    );
    expect(sheet.rows[0]).toEqual({ id: "01", value: "0" });
  });
  it("aligns proportional units only after confirmation", () => {
    const a = source("A", [["Load (kN)"], [1]]),
      b = source("B", [["Load (N)"], [1000]]);
    expect(suggestUnits([a, b], [])[0].factor).toBe(0.001);
    b.map["Load (N)"] = "Load (kN)";
    expect(() => combine([a, b], "Stack", "")).toThrow(/multiplier/);
    b.scale["Load (N)"] = ".001";
    expect(combine([a, b], "Stack", "").rows[1]["Load (kN)"]).toBe("1");
    expect(() => conversion("T (°F)", "T (°C)")).toThrow();
    expect(() => conversion("X (g)", "X (m)")).toThrow();
  });
  it("preserves repeat measurements, rejects duplicate lookup IDs and counts unmatched keys", () => {
    const a = source("left", [["id"], ["a"], ["a"], ["b"]]),
      b = source("right", [
        ["id", "color"],
        ["a", "red"],
        ["z", "blue"],
      ]);
    const joined = combine([a, b], "Lookup", "id");
    expect(joined.rows.map((r) => r.color)).toEqual(["red", "red", ""]);
    expect(joined.unmatched).toBe(1);
    expect(joined.unused).toBe(1);
    b.rows[1].id = "a";
    expect(() => combine([a, b], "Lookup", "id")).toThrow(/unique/);
  });
  it("rejects malformed or nested input", async () => {
    expect(() =>
      source("x", [
        ["x", "x"],
        [1, 2],
      ]),
    ).toThrow();
    await expect(
      readFile(csv("x.json", '[{"a":{"nested":1}}]')),
    ).rejects.toThrow(/Nested/);
  });
  it("previews changes without mutating the source", () => {
    const step = localPlan("fill blanks in A1C (%) with 0", [a1c])!;
    const out = transform(data, step);
    expect(out[6][a1c]).toBe("0");
    expect(data[6][a1c]).toBe("");
    expect(out).toHaveLength(84);
  });
  it("keeps original source rows when removing duplicates", () => {
    const input: Row[] = [
      { a: "0", [origin]: "A" },
      { a: "0", [origin]: "B" },
    ];
    expect(
      transform(input, {
        action: "Remove exact duplicates",
        column: "",
        value: "",
      }),
    ).toEqual(input.slice(0, 1));
  });
});
describe("analysis", () => {
  it.each(["Linear regression", "Random forest"])(
    "uses disjoint groups for %s",
    async (method) => {
      const m = await fit(data, glucose, a1c, "Site", method);
      expect(m.heldOut).toEqual(["East"]);
      expect(m.train).toBe(51);
      expect(m.test).toBe(26);
      expect(m.predictions.every((p) => p.g === "East")).toBe(true);
      expect(m.mae).toBeLessThan(m.baseline);
    },
  );
  it("reports unstable correlations and reproducible intervals", () => {
    expect(
      correlation([
        [1, 1],
        [1, 2],
      ]),
    ).toBeNaN();
    const a = bootstrap(data, a1c, "Site");
    expect(a.values).toEqual(bootstrap(data, a1c, "Site").values);
    expect(a.n).toBe(77);
    expect(a.units).toBe(3);
  });
});
