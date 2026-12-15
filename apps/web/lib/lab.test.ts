import { describe, it, expect } from "vitest";
import {
  demo,
  exampleSources,
  source,
  combine,
  columns,
  localPlan,
  transform,
  origin,
  type Row,
} from "./lab";
import { fit, bootstrap, correlation } from "./statistics";
import { suggestUnits, conversion } from "./units";
import { readFile } from "./files";
const data = demo().versions[0].rows;
const csv = (name: string, text: string) => new File([text], name);
describe("lab tables", () => {
  it("keeps three independent lab examples and a reproducible combined table", () => {
    const raw = exampleSources();
    expect(raw.map((s) => s.rows.length)).toEqual([28, 28, 28]);
    const west = demo(1).versions[0].rows;
    expect(west[0]["Load (N)"]).toBe("2000");
    expect(data[28]["Load (kN)"]).toBe("2");
    expect(data.filter((r) => !r["Strain (%)"])).toHaveLength(9);
    const [suggestion] = suggestUnits(raw, []);
    const { index, h, target, factor } = suggestion;
    raw[index].map[h] = target;
    raw[index].scale[h] = String(factor);
    expect(combine(raw, "Stack", "").rows).toEqual(data);
    west[0]["Load (N)"] = "edited";
    expect(demo(1).versions[0].rows[0]["Load (N)"]).toBe("2000");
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
    const step = localPlan("fill blanks in Strain (%) with 0", ["Strain (%)"])!;
    const out = transform(data, step);
    expect(out[0]["Strain (%)"]).toBe("0");
    expect(data[0]["Strain (%)"]).toBe("");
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
      const m = await fit(data, "Load (kN)", "Strength (MPa)", "Lab", method);
      expect(m.heldOut).toEqual(["East"]);
      expect(m.train).toBe(56);
      expect(m.test).toBe(28);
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
    const a = bootstrap(data, "Strain (%)", "Lab");
    expect(a.values).toEqual(bootstrap(data, "Strain (%)", "Lab").values);
    expect(a.n).toBe(75);
    expect(a.units).toBe(3);
  });
});
