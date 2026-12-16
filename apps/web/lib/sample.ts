import {
  combine,
  keys,
  line,
  missing,
  num,
  origin,
  source,
  transform,
  type Book,
  type Revision,
  type Row,
  type Source,
  type Step,
} from "./lab";
import { glucoseFactor } from "./units";

// A synthetic study modeled on two published sources. Nathan et al. (2008)
// relate average glucose to A1C as AG = 28.7 × A1C − 46.7. Bradwell et al.
// (2022) describe hospitals submitting the same lab test in different units.
// No row describes a real person, and the faults below are planted.
export const sites = ["North", "West", "East"];
export const glucose = "Glucose (mg/dL)",
  glucoseWest = "Glucose (mmol/L)",
  a1c = "A1C (%)";
const perSite = 28;

const wobble = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export function exampleSources(): Source[] {
  return ["North.csv", "West.xlsx · Run 1", "East.tsv"].map((name, g) => {
    const site = sites[g];
    const body = Array.from({ length: perSite }, (_, i) => {
      const n = g * 100 + i;
      const average = 92 + 158 * wobble(n) ** 1.25;
      const noise = wobble(n + 500) + wobble(n + 900) - 1;
      const result = (average + 46.7) / 28.7 + noise * 0.7 + g * 0.08;
      return [
        site[0] + "-" + String(i + 1).padStart(3, "0"),
        // Someone typed a trailing space into part of West's sheet.
        g === 1 && i % 5 === 2 ? "West " : site,
        31 + Math.floor(wobble(n + 1300) * 47),
        g === 1
          ? (average / glucoseFactor).toFixed(1)
          : String(Math.round(average)),
        // Each hospital records a missing result in its own way.
        [
          [6, 15, 23],
          [9, 20],
          [4, 17],
        ][g].includes(i)
          ? ["-999", "NA", ""][g]
          : result.toFixed(1),
      ];
    });
    // East re-sent one page, with the site name padded differently.
    if (g === 2)
      body.push(
        ...body.slice(18, 23).map((r) => r.map((v, j) => (j === 1 ? "East " : v))),
      );
    return source(name, [
      [
        ["Sample ID", "Sample_ID", "Sample no"][g],
        "Site",
        "Age",
        g === 1 ? glucoseWest : glucose,
        a1c,
      ],
      ...body,
    ]);
  });
}

export type Problem = {
  title: string;
  detail: string;
  step: Step;
  open: (rows: Row[]) => number;
};
const fields = (r: Row) =>
  Object.entries(r).filter(([k]) => k !== origin && k !== line);
const count = (rows: Row[], column: string, value: string) =>
  rows.filter((r) => r[column]?.trim() === value).length;

// In the order they should be fixed: padded names hide the repeated rows.
export const problems: Problem[] = [
  {
    title: "West used a different glucose unit",
    detail:
      "West reported mmol/L and the others mg/dL. Until they match, West is missing from the chart.",
    step: { action: "Convert units", column: glucoseWest, value: glucose },
    open: (rows) => rows.filter((r) => !missing(r[glucoseWest])).length,
  },
  {
    title: "Some site names have extra spaces",
    detail:
      "A computer reads “West” and “West ” as two places, so three hospitals look like five.",
    step: { action: "Trim whitespace", column: "", value: "" },
    open: (rows) =>
      rows.filter((r) => fields(r).some(([, v]) => v !== v.trim())).length,
  },
  {
    title: "East sent five rows twice",
    detail:
      "Five people are counted double. The extra spaces were hiding it.",
    step: { action: "Remove exact duplicates", column: "", value: "" },
    open: (rows) => {
      const ids = rows.map((r) => r["Sample ID"]).filter(Boolean);
      return ids.length - new Set(ids).size;
    },
  },
  {
    title: "North typed −999 when there was no result",
    detail: "The average treats −999 as a real test result.",
    step: { action: "Mark missing", column: a1c, value: "-999" },
    open: (rows) => count(rows, a1c, "-999"),
  },
  {
    title: "West typed NA when there was no result",
    detail: "It means the same thing. Both should simply be empty.",
    step: { action: "Mark missing", column: a1c, value: "NA" },
    open: (rows) => count(rows, a1c, "NA"),
  },
];
export const mean = (rows: Row[], column: string) => {
  const values = rows.map((r) => num(r[column])).filter(Number.isFinite);
  return values.reduce((s, v) => s + v, 0) / values.length;
};
export const isStudy = (rows: Row[]) => keys(rows).includes(a1c);

export function demo(index?: number): Book {
  const sources = exampleSources();
  if (index !== undefined) {
    const site = sites[index],
      only = sources[index];
    return {
      id: "example-" + site,
      title: site + " hospital export",
      sources: [only],
      updated: 0,
      versions: [
        { title: only.name, at: 0, rows: combine([only], "Stack", "").rows },
      ],
    };
  }
  return {
    id: "example",
    title: "Three-hospital glucose study",
    study: "glucose",
    updated: 0,
    sources,
    versions: [
      {
        title: "Stacked as received",
        at: 0,
        rows: combine(sources, "Stack", "").rows,
      },
    ],
  };
}

export function cleanDemo(): Book {
  const book = demo();
  const versions: Revision[] = [...book.versions];
  for (const { step, title } of problems)
    versions.push({
      title: step.action + " · " + title,
      at: 0,
      recipe: step,
      rows: transform(versions[versions.length - 1].rows, step),
    });
  return { ...book, id: "example-clean", versions };
}
