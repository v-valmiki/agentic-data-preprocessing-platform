import type { Source } from "./lab";
// Explicit dimensions and case-sensitive symbols. Offset conversions require a separate recipe.
const dimensions: Record<string, [string, number]> = {
  N: ["force", 1],
  kN: ["force", 1000],
  mN: ["force", 0.001],
  Pa: ["pressure", 1],
  kPa: ["pressure", 1e3],
  MPa: ["pressure", 1e6],
  GPa: ["pressure", 1e9],
  m: ["length", 1],
  cm: ["length", 0.01],
  mm: ["length", 0.001],
  µm: ["length", 0.000001],
  g: ["mass", 1],
  kg: ["mass", 1000],
  mg: ["mass", 0.001],
  s: ["time", 1],
  ms: ["time", 0.001],
  min: ["time", 60],
  h: ["time", 3600],
};
// One mmol/L of glucose is 18.0156 mg/dL. The factor depends on the molecule,
// so it applies only to columns that name glucose.
export const glucoseFactor = 18.0156;
const glucose: Record<string, [string, number]> = {
  "mg/dL": ["glucose", 1],
  "mmol/L": ["glucose", glucoseFactor],
};
export function unit(label: string) {
  const match = label.trim().match(/^(.+?)\s*(?:\(([^()]+)\)|\[([^\]]+)\])$/);
  if (!match) return null;
  const symbol = (match[2] || match[3]).trim();
  const field = match[1].trim().toLowerCase();
  const known = /\bglucose\b/.test(field)
    ? { ...dimensions, ...glucose }
    : dimensions;
  return {
    field,
    symbol,
    scale: Object.hasOwn(known, symbol) ? known[symbol] : null,
  };
}
export function conversion(from: string, to: string) {
  const a = unit(from),
    b = unit(to);
  if (!a || !b || a.symbol === b.symbol) return null;
  if (!a.scale || !b.scale || a.scale[0] !== b.scale[0])
    throw Error(
      "Cannot verify " +
        a.symbol +
        " → " +
        b.symbol +
        ". Keep these measures separate.",
    );
  return a.scale[1] / b.scale[1];
}
export function suggestUnits(sources: Source[], existing: string[]) {
  const labels = [...existing, ...sources.flatMap((s) => Object.values(s.map))];
  return sources.flatMap((s, index) =>
    s.headers.flatMap((h) => {
      const u = unit(s.map[h]);
      if (!u) return [];
      const target = labels.find((t) => unit(t)?.field === u.field);
      if (!target || target === s.map[h]) return [];
      try {
        const factor = conversion(h, target);
        return factor ? [{ index, h, target, factor }] : [];
      } catch {
        return [];
      }
    }),
  );
}
