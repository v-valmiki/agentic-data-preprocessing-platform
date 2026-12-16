import { calculate } from "./formula";
import { conversion } from "./units";
export type Row = Record<string, string>;
export type Source = {
  skip?: number;
  name: string;
  headers: string[];
  rows: Row[];
  map: Row;
  scale: Row;
};
export type Revision = {
  title: string;
  rows: Row[];
  at: number;
  recipe?: unknown;
};
export type Book = {
  id: string;
  title: string;
  sources: Source[];
  versions: Revision[];
  updated: number;
  study?: string;
};
export const origin = "Source file",
  line = "Source record";
export const keys = (rows: Row[]) =>
  Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
export const fmt = (x: number) =>
  Number.isFinite(x)
    ? x.toLocaleString("en-US", { maximumSignificantDigits: 5 })
    : "—";
export const num = (s?: string) =>
  s &&
  /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s.trim()) &&
  Number.isFinite(+s)
    ? +s
    : NaN;
// Drops floating-point residue such as 129.72960000000002.
const scaled = (v: number) => String(Number(v.toPrecision(12)));
export const missing = (s?: string) => !s?.trim();
export function columns(rows: Row[]) {
  return keys(rows).map((name) => {
    const values = rows.map((r) => r[name] ?? ""),
      valid = values.filter((v) => !missing(v)),
      numbers = valid.map(num).filter(Number.isFinite);
    const date =
      valid.length > 0 &&
      valid.every(
        (v) =>
          /^\d{4}-\d\d-\d\d(?:T.*)?$/.test(v) && Number.isFinite(Date.parse(v)),
      );
    return {
      name,
      blank: values.length - valid.length,
      unique: new Set(valid).size,
      numeric:
        numbers.length > 0 &&
        numbers.length >= valid.length * 0.8 &&
        !valid.some((v) => /^0\d/.test(v)) &&
        !/^(id|.*[ _]id|Source record)$/i.test(name),
      date,
      invalid: valid.length - numbers.length,
      numbers,
    };
  });
}
function safe(name: string) {
  if (
    !name.trim() ||
    name.length > 150 ||
    name in Object.prototype ||
    [line, origin, "Lookup file", "Lookup record"].includes(name)
  )
    throw Error("Rename the reserved or empty header “" + name + "”.");
  return name;
}
export function source(name: string, grid: unknown[][]): Source {
  const [head, ...body] = grid;
  if (!head?.length || !body.length || head.length > 120 || body.length > 30000)
    throw Error(
      "Expected a header and 1–30,000 records with up to 120 fields.",
    );
  const headers = Array.from(head, (x) => {
    const label = String(x ?? "").trim();
    return safe(
      [line, origin, "Lookup file", "Lookup record"].includes(label)
        ? "Previous " + label
        : label,
    );
  });
  if (new Set(headers).size !== headers.length)
    throw Error(
      "Duplicate field names in " + name + ". Give each column a unique name.",
    );
  const rows = body.map((r, i) => {
    if (r.length > headers.length)
      throw Error("Extra fields at record " + (i + 1) + " in " + name);
    return Object.fromEntries(
      headers.map((h, j) => {
        const v = r[j];
        if (typeof v === "object" && v !== null && !(v instanceof Date))
          throw Error(
            "Nested data in " + h + ". Flatten it into a table first.",
          );
        return [h, v instanceof Date ? v.toISOString() : String(v ?? "")];
      }),
    );
  });
  const map = Object.fromEntries(
    headers.map((h) => [
      h,
      /^sample[ _-]?(id|number|no\.?)$/i.test(h) ? "Sample ID" : h,
    ]),
  );
  return { name, headers, rows, map, scale: {} };
}
export function combine(
  files: Source[],
  mode: "Stack" | "Lookup",
  key: string,
  base: Row[] = [],
) {
  if (!files.length) throw Error("Choose at least one source.");
  const existingNames = new Set(base.map((r) => r[origin]));
  if (
    new Set([...existingNames, ...files.map((f) => f.name)]).size !==
    files.length + existingNames.size
  )
    throw Error("Give each source a distinct filename.");
  const groups = files.map((f) => {
    const names = f.headers.map((h) => safe(f.map[h].trim()));
    f.headers.forEach((h, j) => {
      const required = conversion(h, names[j]);
      if (required && Math.abs(num(f.scale[h] ?? "1") / required - 1) > 1e-10)
        throw Error(
          "Use multiplier " + required + " for " + h + " → " + names[j] + ".",
        );
    });
    if (new Set(names).size !== names.length)
      throw Error("Two columns map to the same field in " + f.name);
    return f.rows.map((r, i) => {
      const row = Object.fromEntries(
        f.headers.map((h, j) => {
          const factor = num(f.scale[h] ?? "1"),
            v = r[h];
          if (!Number.isFinite(factor) || factor <= 0)
            throw Error("Enter a positive multiplier for " + h);
          if (factor === 1 || missing(v)) return [names[j], v];
          if (!Number.isFinite(num(v) * factor))
            throw Error("Cannot scale " + h + " at record " + (i + 1));
          return [names[j], scaled(num(v) * factor)];
        }),
      );
      return { ...row, [origin]: f.name, [line]: String(i + 1) } as Row;
    });
  });
  let rows = base.length ? base : groups.shift()!,
    unmatched = 0,
    unused = 0;
  if (mode === "Stack") rows = rows.concat(...groups);
  else {
    if (
      groups.length !== 1 ||
      !key ||
      !Object.hasOwn(rows[0], key) ||
      !Object.hasOwn(groups[0][0], key)
    )
      throw Error(
        "Choose one measurement table and one lookup with a shared field.",
      );
    const lookup = groups[0],
      index = new Map(lookup.map((r) => [r[key], r]));
    if (index.size !== lookup.length || lookup.some((r) => missing(r[key])))
      throw Error(
        "Lookup keys must be unique and nonblank. Repeated measurement IDs are allowed on the left.",
      );
    const extras = keys(lookup).filter((n) => ![key, line, origin].includes(n));
    if (keys(rows).some((n) => extras.includes(n) || n.startsWith("Lookup ")))
      throw Error("Rename overlapping lookup columns before joining.");
    const used = new Set<string>();
    rows = rows.map((r) => {
      const hit = index.get(r[key]);
      if (!hit) unmatched++;
      else used.add(r[key]);
      return {
        ...r,
        ...Object.fromEntries(extras.map((h) => [h, hit?.[h] ?? ""])),
        "Lookup file": hit?.[origin] ?? "",
        "Lookup record": hit?.[line] ?? "",
      };
    });
    unused = index.size - used.size;
  }
  if (rows.length > 30000 || keys(rows).length * rows.length > 500000)
    throw Error(
      "Split this batch into smaller tables (30,000 records and 500,000 cells per document).",
    );
  return { rows, unmatched, unused };
}
// Renaming a unit in brackets without converting would mislabel every reading.
function conversionNeeded(from: string, to: string) {
  try {
    return conversion(from, to) !== null;
  } catch {
    return true;
  }
}
export const actions = [
  "Trim whitespace",
  "Remove exact duplicates",
  "Drop blank rows",
  "Fill blanks",
  "Mark missing",
  "Convert units",
  "Replace value",
  "Rename column",
  "Remove column",
  "Calculate column",
  "Keep rows where",
  "Filter equals",
  "Sort ascending",
  "Sort descending",
  "Keep first per key",
  "Keep last per key",
  "Show trends",
  "Compare groups",
  "Fit model",
  "Simulate mean",
] as const;
export type Action = (typeof actions)[number];
// "to" is the replacement for Replace value. Other actions ignore it.
export type Step = {
  action: Action;
  column: string;
  value: string;
  to?: string;
};
export const cleaning = actions.slice(0, actions.indexOf("Show trends"));
export const globalOps = actions.slice(0, 2);
const provenance = [origin, line, "Lookup file", "Lookup record"];
export const dataFields = (rows: Row[]) =>
  keys(rows).filter((c) => !provenance.includes(c));
export function comparison(text: string) {
  const m = text.trim().match(/^(>=|<=|!=|=|>|<)\s*(.+)$/);
  if (!m) throw Error("Write a comparison such as >= 5 or != West.");
  const [, sign, target] = m,
    limit = num(target);
  if (/[<>]/.test(sign) && !Number.isFinite(limit))
    throw Error("Compare with a number, such as >= 5.");
  return (cell = "") => {
    if (missing(cell)) return false;
    const n = num(cell);
    if (sign === ">") return n > limit;
    if (sign === "<") return n < limit;
    if (sign === ">=") return n >= limit;
    if (sign === "<=") return n <= limit;
    const same =
      Number.isFinite(n) && Number.isFinite(limit)
        ? n === limit
        : cell.trim() === target.trim();
    return sign === "=" ? same : !same;
  };
}
export function transform(rows: Row[], { action, column, value, to }: Step) {
  const fields = dataFields(rows);
  if (
    !globalOps.includes(action) &&
    action !== "Calculate column" &&
    !fields.includes(column)
  )
    throw Error("Choose a data column first.");
  const seen = new Set<string>();
  switch (action) {
    case "Trim whitespace":
      return rows.map((r) => ({
        ...r,
        ...Object.fromEntries(
          fields
            .filter((c) => Object.hasOwn(r, c))
            .map((c) => [c, r[c].trim()]),
        ),
      }));
    case "Keep first per key":
    case "Keep last per key":
    case "Remove exact duplicates": {
      const reverse = action === "Keep last per key";
      const out = (reverse ? [...rows].reverse() : rows).filter((r) => {
        const id =
          action === "Remove exact duplicates"
            ? JSON.stringify(fields.map((c) => r[c] ?? ""))
            : r[column];
        if (missing(id)) return true;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      return reverse ? out.reverse() : out;
    }
    case "Fill blanks":
      if (!value.trim()) throw Error("Enter a replacement.");
      return rows.map((r) =>
        missing(r[column]) ? { ...r, [column]: value } : r,
      );
    case "Mark missing":
      if (!value.trim()) throw Error("Enter the code that means no result.");
      return rows.map((r) =>
        r[column]?.trim() === value.trim() ? { ...r, [column]: "" } : r,
      );
    case "Replace value":
      if (!value.trim()) throw Error("Enter the value to replace.");
      if (!to?.trim())
        throw Error("Enter the new value. To empty cells, use Mark missing.");
      return rows.map((r) =>
        r[column]?.trim() === value.trim() ? { ...r, [column]: to } : r,
      );
    case "Rename column": {
      const name = safe(value.trim());
      if (fields.includes(name))
        throw Error("A column named “" + name + "” already exists.");
      if (conversionNeeded(column, name))
        throw Error("That changes the unit. Use Convert units instead.");
      return rows.map(
        (r) =>
          Object.fromEntries(
            Object.entries(r).map(([k, v]) => [k === column ? name : k, v]),
          ) as Row,
      );
    }
    case "Remove column":
      if (fields.length < 2) throw Error("Keep at least one column.");
      return rows.map((r) => {
        const rest = { ...r };
        delete rest[column];
        return rest;
      });
    case "Calculate column": {
      const name = safe(column.trim());
      if (fields.includes(name))
        throw Error("A column named “" + name + "” already exists.");
      if (fields.length >= 120)
        throw Error("The table has 120 columns already.");
      const run = calculate(value, fields);
      return rows.map((r) => {
        const n = run((c) => num(r[c]));
        return { ...r, [name]: Number.isFinite(n) ? scaled(n) : "" };
      });
    }
    case "Keep rows where": {
      const keep = comparison(value);
      return rows.filter((r) => keep(r[column]));
    }
    case "Convert units": {
      const factor = fields.includes(value) ? conversion(column, value) : null;
      if (!factor) throw Error("Choose a column in a compatible unit.");
      return rows.map((r) => {
        const { [column]: from, ...rest } = r;
        if (missing(from)) return rest as Row;
        if (!missing(r[value]))
          throw Error("Some rows already have both columns filled.");
        if (!Number.isFinite(num(from)))
          throw Error("Cannot convert “" + from + "”. Mark it missing first.");
        return { ...rest, [value]: scaled(num(from) * factor) } as Row;
      });
    }
    case "Drop blank rows":
      return rows.filter((r) => !missing(r[column]));
    case "Filter equals":
      return rows.filter((r) => r[column] === value);
    case "Sort ascending":
    case "Sort descending": {
      const numeric = rows.every(
        (r) => missing(r[column]) || Number.isFinite(num(r[column])),
      );
      return [...rows].sort((a, b) =>
        missing(a[column])
          ? +!missing(b[column])
          : missing(b[column])
            ? -1
            : (numeric
                ? num(a[column]) - num(b[column])
                : a[column].localeCompare(b[column])) *
              (action === "Sort ascending" ? 1 : -1),
      );
    }
    default:
      throw Error("Unknown transformation.");
  }
}
export function localPlan(text: string, fields: string[]): Step | null {
  const t = text.toLowerCase();
  if (/\bconvert\b/.test(t)) {
    const named = fields
      .filter((c) => t.includes(c.toLowerCase()))
      .sort((a, b) => t.indexOf(a.toLowerCase()) - t.indexOf(b.toLowerCase()));
    return {
      action: "Convert units",
      column: named[0] ?? "",
      value: named[1] ?? "",
    };
  }
  const code = text.match(
    /\b(?:mark|treat|replace)\s+["“]?([^\s"”]+)["”]?\s+(?:as|with)\s+(?:missing|blanks?)\b/i,
  );
  if (code)
    return {
      action: "Mark missing",
      column:
        [...fields]
          .sort((a, b) => b.length - a.length)
          .find((c) => t.includes(c.toLowerCase())) ?? "",
      value: code[1],
    };
  const column =
    [...fields]
      .sort((a, b) => b.length - a.length)
      .find((c) => t.includes(c.toLowerCase())) ?? "";
  const action: Action | undefined = /simulat|bootstrap/.test(t)
    ? "Simulate mean"
    : /model|predict|regress/.test(t)
      ? "Fit model"
      : /compare|group/.test(t)
        ? "Compare groups"
        : /trend|plot|chart|visual|explain|correlat/.test(t)
          ? "Show trends"
          : /trim|whitespace/.test(t)
            ? "Trim whitespace"
            : /duplicat|dedup/.test(t)
              ? /last/.test(t)
                ? "Keep last per key"
                : /first/.test(t)
                  ? "Keep first per key"
                  : "Remove exact duplicates"
              : /sort/.test(t)
                ? /desc|highest/.test(t)
                  ? "Sort descending"
                  : "Sort ascending"
                : /drop|remove/.test(t) && /blank|missing|null/.test(t)
                  ? "Drop blank rows"
                  : /fill/.test(t)
                    ? "Fill blanks"
                    : /filter|equals/.test(t)
                      ? "Filter equals"
                      : undefined;
  return action
    ? {
        action,
        column,
        value: text.match(/(?:with |equals |=[ ]*)(.+)$/i)?.[1] ?? "",
      }
    : null;
}
