import {
  columns,
  comparison,
  dataFields,
  line,
  num,
  origin,
  type Row,
} from "../lab";
import { bootstrap, correlation, fit, mean } from "../statistics";
import { findProblems } from "./findings";
import { tools, type ToolName } from "./tools";

export type ChartConfig = { x: string; y: string; group: string; kind: string };
// What a step shows in the conversation, beside the text the model reads.
export type Artifact =
  | { type: "chart"; config: ChartConfig; version: number }
  | { type: "numbers"; title: string; items: [string, string][] }
  | { type: "table"; head: string[]; body: string[][] }
  | {
      type: "findings";
      items: { title: string; count: number; fix: boolean }[];
    };
export type Outcome = {
  result: Record<string, unknown>;
  // One plain sentence for the trace and the rule-based planner.
  note: string;
  artifact?: Artifact;
};
const round = (n: number) => Number(n.toPrecision(4));
const base = (s: string) =>
  s
    .replace(/\s*[([][^)\]]*[)\]]\s*$/, "")
    .trim()
    .toLowerCase();

// Models often drop the unit or change capitals, so accept a unique near match.
export function resolve(name: string | undefined, fields: string[]) {
  if (!name) return "";
  if (fields.includes(name)) return name;
  const lower = name.trim().toLowerCase(),
    near = fields.filter((f) => f.toLowerCase() === lower),
    loose = fields.filter((f) => base(f) === base(name));
  if (near.length === 1) return near[0];
  if (loose.length === 1) return loose[0];
  throw Error(
    `There is no column named “${name}”. The columns are: ${fields.join(", ")}.`,
  );
}

export async function execute(
  name: string,
  raw: unknown,
  rows: Row[],
  version: number,
): Promise<Outcome> {
  if (!Object.hasOwn(tools, name)) throw Error("Unknown tool " + name + ".");
  const tool = name as ToolName,
    fields = dataFields(rows);
  switch (tool) {
    case "look_at_table": {
      const profile = columns(rows).filter((c) => fields.includes(c.name));
      const files = new Set(rows.map((r) => r[origin])).size;
      return {
        result: {
          rows: rows.length,
          files,
          columns: profile.map((c) => ({
            name: c.name,
            type: c.numeric ? "number" : c.date ? "date" : "text",
            empty: c.blank,
            different: c.unique,
            ...(c.numeric && {
              lowest: c.numbers.reduce((a, b) => Math.min(a, b), Infinity),
              highest: c.numbers.reduce((a, b) => Math.max(a, b), -Infinity),
              average: round(mean(c.numbers)),
              ...(c.invalid && { notNumbers: c.invalid }),
            }),
            examples: [
              ...new Set(
                rows.slice(0, 400).map((r) => (r[c.name] ?? "").slice(0, 40)),
              ),
            ]
              .filter(Boolean)
              .slice(0, 3),
          })),
        },
        note: `${rows.length} rows and ${fields.length} columns from ${files} ${files === 1 ? "file" : "files"}`,
      };
    }
    case "find_problems": {
      const found = findProblems(rows),
        fixes = found.filter((f) => f.fix);
      return {
        result: {
          problems: found.slice(0, 25).map(({ title, detail, count, fix }) => ({
            title,
            detail,
            count,
            ...(fix ? { suggested_step: fix } : { needs_judgment: true }),
          })),
        },
        note: found.length
          ? `${found.length} ${found.length === 1 ? "thing" : "things"} to look at, ${fixes.length} with a suggested fix`
          : "Nothing needs fixing",
        artifact: {
          type: "findings",
          items: found.slice(0, 25).map((f) => ({
            title: f.title,
            count: f.count,
            fix: !!f.fix,
          })),
        },
      };
    }
    case "get_rows": {
      const a = tools.get_rows.schema.parse(raw),
        c = resolve(a.column, fields),
        keep = c && a.comparison ? comparison(a.comparison) : null,
        hits = keep ? rows.filter((r) => keep(r[c])) : rows,
        some = hits.slice(0, 8),
        head = [...fields.slice(0, 12), origin, line];
      return {
        result: {
          matching: hits.length,
          shown: some.map((r) =>
            Object.fromEntries(head.map((h) => [h, (r[h] ?? "").slice(0, 80)])),
          ),
        },
        note: keep
          ? `${hits.length} rows where ${c} ${a.comparison}`
          : `First ${some.length} rows`,
        artifact: {
          type: "table",
          head,
          body: some.map((r) => head.map((h) => r[h] ?? "")),
        },
      };
    }
    case "summarize": {
      const a = tools.summarize.schema.parse(raw),
        measure = resolve(a.measure, fields),
        group = resolve(a.group, fields),
        groups = new Map<string, number[]>();
      for (const r of rows) {
        const v = num(r[measure]),
          g = group ? r[group]?.trim() || "(empty)" : "All rows";
        if (!Number.isFinite(v)) continue;
        const list = groups.get(g);
        if (list) list.push(v);
        else groups.set(g, [v]);
      }
      if (!groups.size) throw Error(measure + " has no numbers to summarize.");
      if (groups.size > 40)
        throw Error(group + " has too many different values to compare.");
      const body = [...groups].map(([g, v]) => {
        const s = [...v].sort((x, y) => x - y),
          m = s.length / 2;
        return {
          group: g,
          count: v.length,
          average: round(mean(v)),
          median: round(
            s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2,
          ),
          lowest: s[0],
          highest: s[s.length - 1],
        };
      });
      return {
        result: { measure, groups: body },
        note:
          `Average ${measure}: ` +
          body
            .slice(0, 6)
            .map((b) => (group ? b.group + " " : "") + b.average)
            .join(", "),
        artifact: {
          type: "table",
          head: [
            group || "Rows",
            "Count",
            "Average",
            "Median",
            "Lowest",
            "Highest",
          ],
          body: body.map((b) => Object.values(b).map(String)),
        },
      };
    }
    case "draw_chart": {
      const a = tools.draw_chart.schema.parse(raw),
        y = resolve(a.y, fields),
        x = resolve(a.x, fields),
        group = resolve(a.group, fields),
        profile = columns(rows),
        of = (n: string) => profile.find((c) => c.name === n);
      if (!of(y)?.numeric) throw Error(y + " is not a number column.");
      const pair = a.kind === "scatter" || a.kind === "line";
      if (pair && (!x || x === y)) throw Error("Choose a different x column.");
      if (pair && !of(x)?.numeric && !of(x)?.date)
        throw Error(x + " must hold numbers or dates. Try average_by_group.");
      if (group && a.kind !== "distribution" && of(group)!.unique > 12)
        throw Error(group + " has more than 12 values. Choose another group.");
      const points = pair
        ? rows
            .map((r) => [of(x)?.date ? Date.parse(r[x]) : num(r[x]), num(r[y])])
            .filter((p) => p.every(Number.isFinite))
        : [];
      const r = pair ? correlation(points) : NaN;
      const title = pair
        ? `${y} against ${x}`
        : a.kind === "distribution"
          ? `How ${y} is spread`
          : `Average ${y}${group ? " by " + group : ""}`;
      return {
        result: {
          shown: title,
          ...(pair && {
            points: points.length,
            correlation: Number.isFinite(r) ? round(r) : "no variation",
          }),
          reminder: "The user can see this chart. Correlation is not cause.",
        },
        note: title + (Number.isFinite(r) ? `, r = ${r.toFixed(2)}` : ""),
        artifact: {
          type: "chart",
          version,
          config: {
            x,
            y,
            group,
            kind: {
              scatter: "Scatter",
              line: "Time series",
              average_by_group: "Group means",
              distribution: "Distribution",
            }[a.kind],
          },
        },
      };
    }
    case "test_prediction": {
      const a = tools.test_prediction.schema.parse(raw),
        m = await fit(
          rows,
          resolve(a.x, fields),
          resolve(a.y, fields),
          resolve(a.group, fields),
          a.method ?? "Linear regression",
        ),
        better = m.mae < m.baseline;
      return {
        result: {
          method: m.method,
          formula: m.description,
          average_miss: round(m.mae),
          miss_if_only_guessing: round(m.baseline),
          learned_from_rows: m.train,
          tested_on_rows: m.test,
          ...(m.group && { never_seen: m.heldOut.slice(0, 5) }),
          skipped_rows: m.excluded,
        },
        note: `${m.y} from ${m.x}: misses by ${round(m.mae)} on average, ${better ? "better" : "no better"} than guessing (${round(m.baseline)})`,
        artifact: {
          type: "numbers",
          title: `Predicting ${m.y} from ${m.x}`,
          items: [
            ["Average miss", String(round(m.mae))],
            ["Miss if only guessing", String(round(m.baseline))],
            [
              "Tested on",
              m.group && m.heldOut.length < 4
                ? m.heldOut.join(", ")
                : m.test + " rows",
            ],
          ],
        },
      };
    }
    case "estimate_average": {
      const a = tools.estimate_average.schema.parse(raw),
        measure = resolve(a.measure, fields),
        group = resolve(a.group, fields),
        b = bootstrap(rows, measure, group);
      return {
        result: {
          measure,
          likely_low: round(b.low),
          likely_high: round(b.high),
          range: "95% percentile bootstrap",
          groups_resampled: b.units,
          rows_used: b.n,
          ...(b.units < 10 && { caution: "Few groups, so this is rough." }),
        },
        note: `Average ${measure} is likely between ${round(b.low)} and ${round(b.high)}`,
        artifact: {
          type: "numbers",
          title: `Average ${measure}`,
          items: [
            ["Likely lowest", String(round(b.low))],
            ["Likely highest", String(round(b.high))],
            ["Based on", b.n + " rows"],
          ],
        },
      };
    }
    default:
      throw Error("This tool waits for a person.");
  }
}
