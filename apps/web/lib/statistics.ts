import { num, fmt, type Row } from "./lab";
export const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Could not complete this action.";
export function correlation(points: number[][]) {
  const a = mean(points.map((p) => p[0])),
    b = mean(points.map((p) => p[1]));
  let ab = 0,
    aa = 0,
    bb = 0;
  for (const [x, y] of points) {
    ab += (x - a) * (y - b);
    aa += (x - a) ** 2;
    bb += (y - b) ** 2;
  }
  return ab / Math.sqrt(aa * bb);
}
export function histogram(xs: number[]) {
  const a = Math.min(...xs),
    b = Math.max(...xs),
    n = b === a ? 1 : Math.min(24, Math.ceil(Math.sqrt(xs.length))),
    step = (b - a) / n || 1;
  const buckets = Array<number>(n).fill(0);
  xs.forEach((v) => buckets[Math.min(n - 1, Math.floor((v - a) / step))]++);
  return { labels: buckets.map((_, i) => fmt(a + step * i)), values: buckets };
}
export function bootstrap(rows: Row[], y: string, group: string) {
  const groups = new Map<string, number[]>();
  rows.forEach((r, i) => {
    const value = num(r[y]),
      k = group ? r[group] : String(i);
    if (!Number.isFinite(value) || !k?.trim()) return;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(value);
  });
  const units = [...groups.values()].map((a) => [
    a.reduce((s, v) => s + v, 0),
    a.length,
  ]);
  if (units.length < 3)
    throw Error("Choose at least three independent groups or observations.");
  let seed = 73;
  const values = Array.from({ length: 1000 }, () => {
    let sum = 0,
      count = 0;
    for (let i = 0; i < units.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const [s, n] = units[Math.floor((seed / 4294967296) * units.length)];
      sum += s;
      count += n;
    }
    return sum / count;
  }).sort((a, b) => a - b);
  return {
    values,
    low: values[25],
    high: values[974],
    units: units.length,
    n: units.reduce((a, v) => a + v[1], 0),
    seed: 73,
  };
}
export async function fit(
  rows: Row[],
  x: string,
  y: string,
  group: string,
  method: string,
) {
  if (!x || !y || x === y || [x, y].includes(group))
    throw Error(
      "Choose separate numeric predictor, response and optional grouping field.",
    );
  const pairs = rows
    .map((r, i) => ({
      x: num(r[x]),
      y: num(r[y]),
      g: group ? r[group] : String(i),
      i,
    }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.g?.trim());
  const groups = [...new Set(pairs.map((p) => p.g))];
  if (groups.length < 2 || pairs.length < 12)
    throw Error("Need 12 complete pairs and at least two groups.");
  const holdout = new Set(groups.slice(-Math.ceil(groups.length * 0.2)));
  const train = pairs.filter((p) => !holdout.has(p.g)),
    test = pairs.filter((p) => holdout.has(p.g));
  if (
    test.length < 2 ||
    train.length < 8 ||
    new Set(train.map((p) => p.x)).size < 2
  )
    throw Error(
      "Insufficient training variation or too few held-out observations.",
    );
  const tx = train.map((p) => p.x),
    ty = train.map((p) => p.y);
  let predict: (v: number) => number, description: string;
  if (method === "Random forest") {
    if (train.length > 5000)
      throw Error("Use linear regression above 5,000 training rows.");
    const { RandomForestRegression } = await import("ml-random-forest");
    const forest = new RandomForestRegression({
      seed: 73,
      nEstimators: 32,
      maxFeatures: 1,
      noOOB: true,
      treeOptions: { maxDepth: 8 },
    });
    forest.train(
      tx.map((v) => [v]),
      ty,
    );
    predict = (v) => forest.predict([[v]])[0];
    description = "32 trees · depth ≤ 8 · seed 73";
  } else {
    const { SimpleLinearRegression } =
      await import("ml-regression-simple-linear");
    const model = new SimpleLinearRegression(tx, ty);
    predict = (v) => model.slope * v + model.intercept;
    description =
      y +
      " = " +
      fmt(model.intercept) +
      " + (" +
      fmt(model.slope) +
      " × " +
      x +
      ")";
  }
  const avg = mean(ty),
    predictions = test.map((p) => ({ ...p, predicted: predict(p.x) }));
  if (predictions.some((p) => !Number.isFinite(p.predicted)))
    throw Error("Fit produced non-finite values.");
  const mae = mean(predictions.map((p) => Math.abs(p.y - p.predicted))),
    baseline = mean(test.map((p) => Math.abs(p.y - avg)));
  return {
    x,
    y,
    group,
    method,
    description,
    train: train.length,
    test: test.length,
    excluded: rows.length - pairs.length,
    heldOut: [...holdout],
    mae,
    baseline,
    predictions,
  };
}
