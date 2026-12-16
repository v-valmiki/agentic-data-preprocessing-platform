import {
  columns,
  dataFields,
  keys,
  missing,
  num,
  transform,
  type Row,
  type Step,
} from "../lab";
import { conversion, unit } from "../units";

export type Finding = {
  title: string;
  detail: string;
  count: number;
  // Absent when a person has to judge what the values mean.
  fix?: Step;
};
const noResult =
  /^(na|n\/a|n\.a\.|nan|null|none|nil|missing|unknown|not available|#n\/a|-{1,3}|\?|\.)$/i;
const qualified = /^([<>≤≥]\s*[\d.]+|nd|bdl|bql|blq|lod|<\s*lod|trace)$/i;
const numericCode = /^-?9{2,6}(\.0+)?$/;
const tidy = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");

// Each fix is tried on a draft, because one problem can hide another: stray
// spaces hide repeated rows, and a -999 must go before units are converted.
export function findProblems(rows: Row[]) {
  const found: Finding[] = [];
  let draft = rows;
  function add(f: Finding) {
    if (f.fix)
      try {
        const next = transform(draft, f.fix);
        if (!next.length) return;
        draft = next;
      } catch {
        f.fix = undefined;
      }
    found.push(f);
  }
  const spaced = rows.filter((r) =>
    dataFields(rows).some((c) => r[c] && r[c] !== r[c].trim()),
  ).length;
  if (spaced)
    add({
      title: "Extra spaces around text",
      detail:
        "The same name with a stray space counts as a different value, so groups split and repeats hide.",
      count: spaced,
      fix: { action: "Trim whitespace", column: "", value: "" },
    });
  for (const c of dataFields(draft)) {
    const cells = draft.map((r) => r[c]?.trim()).filter(Boolean) as string[];
    const numbers = cells.filter((v) => Number.isFinite(num(v)));
    if (!numbers.length || numbers.length < cells.length * 0.5) continue;
    const counts = new Map<string, number>();
    cells.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
    const real = numbers.filter((v) => !numericCode.test(v)).map(num);
    const low = real.reduce((a, b) => Math.min(a, b), Infinity),
      high = real.reduce((a, b) => Math.max(a, b), -Infinity);
    for (const [v, count] of counts) {
      const coded =
        noResult.test(v) ||
        (numericCode.test(v) &&
          real.length > 0 &&
          (num(v) < 0 ? low >= 0 : num(v) > 98 && num(v) > high * 3));
      if (coded)
        add({
          title: `“${v}” stands for “no result” in ${c}`,
          detail: Number.isFinite(num(v))
            ? "Left in, it is averaged and charted as if it were a real reading."
            : "It is text in a column of numbers. Empty cells mean the same thing.",
          count,
          fix: { action: "Mark missing", column: c, value: v },
        });
    }
    const limits = cells.filter((v) => qualified.test(v)).length;
    if (limits)
      add({
        title: `Detection-limit results in ${c}`,
        detail:
          "Values such as <0.1 or ND mean “too low to measure”, not “missing”. How to treat them is a scientific choice.",
        count: limits,
      });
  }
  for (const from of dataFields(draft)) {
    const u = unit(from);
    if (!u || !dataFields(draft).includes(from)) continue;
    const to = dataFields(draft).find(
      (c) =>
        c !== from &&
        unit(c)?.field === u.field &&
        unit(c)?.symbol !== u.symbol,
    );
    if (!to) continue;
    const filled = (c: string) => draft.filter((r) => !missing(r[c])).length;
    // Convert the smaller column into the larger one.
    if (filled(from) > filled(to)) continue;
    let factor: number | null = null;
    try {
      factor = conversion(from, to);
    } catch {
      factor = null;
    }
    add({
      title: `${from} and ${to} are the same measurement`,
      detail: factor
        ? "The readings sit in two columns with different units, so they can’t be compared yet."
        : "The units can’t be converted safely, so these columns need a person to check them.",
      count: filled(from),
      fix: factor
        ? { action: "Convert units", column: from, value: to }
        : undefined,
    });
  }
  for (const c of columns(draft)) {
    if (
      c.numeric ||
      c.date ||
      c.unique > 60 ||
      !dataFields(draft).includes(c.name)
    )
      continue;
    const groups = new Map<string, Map<string, number>>();
    draft.forEach((r) => {
      const v = r[c.name]?.trim();
      if (!v) return;
      const g = groups.get(tidy(v)) ?? new Map<string, number>();
      groups.set(tidy(v), g.set(v, (g.get(v) ?? 0) + 1));
    });
    for (const g of groups.values()) {
      if (g.size < 2) continue;
      const [[keep], ...others] = [...g].sort((a, b) => b[1] - a[1]);
      for (const [v, count] of others)
        add({
          title: `“${v}” and “${keep}” look like the same ${c.name}`,
          detail: "They differ only in capitals, spaces or dashes.",
          count,
          fix: { action: "Replace value", column: c.name, value: v, to: keep },
        });
    }
  }
  const unique = transform(draft, {
    action: "Remove exact duplicates",
    column: "",
    value: "",
  }).length;
  if (unique < draft.length)
    add({
      title: "Rows that repeat another row exactly",
      detail:
        "Every column matches. Skip this if your lab records identical repeat measurements on purpose.",
      count: draft.length - unique,
      fix: { action: "Remove exact duplicates", column: "", value: "" },
    });
  const id = dataFields(draft).find((c) => /\b(id|identifier)$/i.test(c));
  if (id) {
    const ids = draft.map((r) => r[id]).filter((v) => !missing(v));
    const repeats = ids.length - new Set(ids).size;
    if (repeats)
      add({
        title: `${id} appears more than once`,
        detail:
          "These may be repeat measurements of one sample. Group by this column when you test a prediction.",
        count: repeats,
      });
  }
  for (const c of columns(draft)) {
    if (
      c.blank &&
      keys(draft).includes(c.name) &&
      dataFields(draft).includes(c.name)
    )
      add({
        title: `${c.name} has empty cells`,
        detail:
          "If a result is truly missing, leave it empty. Filling it in would invent data.",
        count: c.blank,
      });
    if (c.numeric && c.numbers.length >= 12) {
      const sorted = [...c.numbers].sort((a, b) => a - b),
        at = (q: number) => sorted[Math.floor((sorted.length - 1) * q)],
        spread = at(0.75) - at(0.25),
        far = sorted.filter(
          (v) => v < at(0.25) - 3 * spread || v > at(0.75) + 3 * spread,
        );
      if (spread > 0 && far.length)
        add({
          title: `${c.name} has values far from the rest`,
          detail:
            "For example " +
            far.slice(0, 3).join(", ") +
            ". They could be typing mistakes or real results.",
          count: far.length,
        });
    }
  }
  return found;
}

export type Change = {
  step: Step;
  changed: number;
  removed: number;
  example?: string;
  error?: string;
  rows: Row[];
};
// Runs the steps in order on a copy. A step that fails is reported and skipped.
export function previewSteps(rows: Row[], steps: Step[]) {
  let draft = rows;
  return steps.map((step): Change => {
    try {
      const next = transform(draft, step);
      if (!next.length) throw Error("This would remove every row.");
      const before = draft,
        removed = before.length - next.length;
      let changed = 0,
        example: string | undefined;
      if (!removed && !step.action.startsWith("Sort"))
        next.forEach((r, i) => {
          if (JSON.stringify(r) === JSON.stringify(before[i])) return;
          changed++;
          if (example) return;
          const name = [
            ...new Set([...Object.keys(before[i]), ...Object.keys(r)]),
          ].find((k) => (r[k] ?? "") !== (before[i][k] ?? ""));
          if (step.action === "Convert units")
            example = `${before[i][step.column]} → ${r[step.value]}`;
          else if (name)
            example = `“${before[i][name] || "empty"}” → “${r[name] || "empty"}”`;
        });
      draft = next;
      return { step, changed, removed, example, rows: next };
    } catch (e) {
      return {
        step,
        changed: 0,
        removed: 0,
        error: e instanceof Error ? e.message : "This step can’t run.",
        rows: draft,
      };
    }
  });
}
export function describeStep({ action, column, value, to }: Step) {
  switch (action) {
    case "Trim whitespace":
      return "Remove extra spaces from every cell";
    case "Remove exact duplicates":
      return "Remove rows that repeat another row";
    case "Drop blank rows":
      return `Remove rows where ${column} is empty`;
    case "Fill blanks":
      return `Write “${value}” into empty ${column} cells`;
    case "Mark missing":
      return `Treat “${value}” as no result in ${column}`;
    case "Convert units":
      return `Convert ${column} to ${value}`;
    case "Replace value":
      return `Change “${value}” to “${to}” in ${column}`;
    case "Rename column":
      return `Rename ${column} to ${value}`;
    case "Remove column":
      return `Remove the column ${column}`;
    case "Calculate column":
      return `Add ${column} = ${value}`;
    case "Keep rows where":
      return `Keep rows where ${column} ${value}`;
    case "Filter equals":
      return `Keep rows where ${column} is “${value}”`;
    case "Sort ascending":
      return `Sort by ${column}, lowest first`;
    case "Sort descending":
      return `Sort by ${column}, highest first`;
    case "Keep first per key":
      return `Keep the first row for each ${column}`;
    case "Keep last per key":
      return `Keep the last row for each ${column}`;
    default:
      return action;
  }
}
