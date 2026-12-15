"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Play, Info } from "lucide-react";
import { fmt, num, columns, type Row } from "@/lib/lab";
import {
  correlation,
  histogram,
  mean,
  fit,
  bootstrap,
  errorMessage,
} from "@/lib/statistics";
import { save } from "@/lib/files";
import type { EChartsOption, ECharts } from "echarts";
export function Select({
  label,
  value,
  list,
  onChange,
  empty,
}: {
  label: string;
  value: string;
  list: string[];
  onChange: (v: string) => void;
  empty?: string;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {list.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
function Chart({ option, light }: { option: EChartsOption; light: boolean }) {
  const el = useRef<HTMLDivElement>(null),
    instance = useRef<ECharts | null>(null);
  useEffect(() => {
    let disposed = false,
      observer: ResizeObserver | undefined;
    Promise.all([
      import("echarts"),
      // Labels are measured once, so the font has to be ready first.
      document.fonts.load('12px "Departure Mono"').catch(() => null),
    ]).then(([ec]) => {
      if (disposed || !el.current) return;
      const plot = ec.init(el.current, undefined, { renderer: "svg" });
      instance.current = plot;
      const ink = light ? "#465467" : "#a2acbd",
        line = light ? "#d9dfe9" : "#2a3242";
      const axis = {
        axisLabel: { color: ink, hideOverlap: true },
        nameTextStyle: { color: ink },
        splitLine: { lineStyle: { color: line, type: [2, 6] } },
        axisLine: { lineStyle: { color: line } },
        nameLocation: "middle",
        nameGap: 34,
      };
      plot.setOption({
        color: light
          ? ["#2268ce", "#008376", "#bd6500", "#9547c7"]
          : ["#7aa9ff", "#59d9c6", "#ffb275", "#c499ff", "#ef8faf"],
        animationDuration: 350,
        aria: { enabled: true },
        textStyle: {
          fontFamily: "Departure Mono, Consolas, monospace",
          color: ink,
        },
        legend: {
          top: 2,
          left: "center",
          textStyle: { color: ink },
          icon: "rect",
          itemWidth: 9,
          itemHeight: 9,
          type: "scroll",
        },
        grid: { top: 53, bottom: 65, left: 78, right: 30 },
        tooltip: { trigger: "item", renderMode: "richText" },
        dataZoom: [{ type: "inside", zoomOnMouseWheel: "ctrl" }],
        ...option,
        xAxis: { ...axis, ...option.xAxis },
        yAxis: { ...axis, nameGap: 52, ...option.yAxis },
      });
      observer = new ResizeObserver(() => plot.resize());
      observer.observe(el.current);
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      instance.current?.dispose();
      instance.current = null;
    };
  }, [option, light]);
  return (
    <div className="plot">
      <div ref={el} className="canvas" />
      <button
        className="svg"
        title="Download SVG"
        aria-label="Download chart"
        onClick={() => {
          if (instance.current)
            save(
              "numa-chart.svg",
              instance.current.renderToSVGString(),
              "image/svg+xml",
            );
        }}
      >
        <Download size={16} />
      </button>
    </div>
  );
}
type Config = { x: string; y: string; group: string; kind: string };
export function defaults(rows: Row[]): Config {
  const profile = columns(rows),
    nums = profile.filter((c) => c.numeric),
    date = profile.find((c) => c.date);
  const x =
    date?.name ||
    nums.find((c) => /^(load|glucose)/i.test(c.name))?.name ||
    nums[0]?.name ||
    "";
  return {
    x,
    y:
      nums.find((c) => /^(strength|a1c)/i.test(c.name))?.name ||
      nums.find((c) => c.name !== x)?.name ||
      nums[0]?.name ||
      "",
    group:
      profile.find(
        (c) =>
          !c.numeric &&
          !c.date &&
          !/\bid\b/i.test(c.name) &&
          c.unique >= 2 &&
          c.unique <= 8,
      )?.name || "",
    kind: "Auto",
  };
}
export function describe(rows: Row[], { x, y, group, kind }: Config) {
  const meta = columns(rows),
    date = meta.find((c) => c.name === x)?.date;
  const type =
    kind === "Auto"
      ? date
        ? "Time series"
        : x && x !== y
          ? "Scatter"
          : "Distribution"
      : kind;
  let option: EChartsOption = {},
    title = "",
    summary = "";
  const pts = rows
    .map((r) => ({
      x: date ? Date.parse(r[x]) : num(r[x]),
      y: num(r[y]),
      g: group ? r[group] || "(blank)" : y,
    }))
    .filter(
      (p) =>
        Number.isFinite(p.y) &&
        (type === "Distribution" ||
          type === "Group means" ||
          Number.isFinite(p.x)),
    );
  const groups = Array.from(new Set(pts.map((p) => p.g)));
  if (!pts.length)
    return {
      title: "Choose a numerical measure",
      summary: "No usable values in this selection.",
      option: null,
    };
  if (groups.length > 12 && type !== "Distribution")
    return {
      title: "Too many groups",
      summary: "Choose a field with up to 12 categories or clear the grouping.",
      option: null,
    };
  if (type === "Distribution") {
    const values = pts.map((p) => p.y),
      h = histogram(values);
    title = y + " distribution";
    summary =
      "Mean " +
      fmt(mean(values)) +
      " · Range " +
      fmt(Math.min(...values)) +
      " to " +
      fmt(Math.max(...values)) +
      ".";
    option = {
      xAxis: { type: "category", data: h.labels, name: y + " · bin start" },
      yAxis: { type: "value", name: "Count" },
      series: [
        {
          name: "Frequency",
          type: "bar",
          data: h.values,
          barCategoryGap: "6%",
        },
      ],
    };
  } else if (type === "Group means") {
    const values = groups
      .map((g) => {
        const a = pts.filter((p) => p.g === g);
        return { name: g, value: mean(a.map((p) => p.y)), n: a.length };
      })
      .sort((a, b) => b.value - a.value);
    title = "Average " + y + (group ? " by " + group : "");
    summary =
      values
        .map((v) => v.name + " " + fmt(v.value) + " (n=" + v.n + ")")
        .join(" · ") + ".";
    option = {
      xAxis: { type: "category", data: values.map((v) => v.name) },
      yAxis: { type: "value", name: y },
      series: [
        {
          name: "Mean",
          type: "bar",
          data: values,
          barMaxWidth: 65,
          colorBy: "data",
        },
      ],
    };
  } else {
    const r = correlation(pts.map((p) => [p.x, p.y]));
    title = y + " by " + x;
    summary =
      x === y
        ? "Choose different fields for an association."
        : Number.isFinite(r)
          ? "Across complete observations, " +
            y +
            (Math.abs(r) < 0.1
              ? " shows little linear association with "
              : r > 0
                ? " tends to increase with "
                : " tends to decrease with ") +
            x +
            " (Pearson r = " +
            r.toFixed(2) +
            "). " +
            (group
              ? "This pooled estimate may hide differences between groups. "
              : "") +
            "Association does not establish cause."
          : "There is too little variation to estimate a linear relationship.";
    if (groups.length > 1 && Number.isFinite(r)) {
      const byGroup = groups
        .map((g) => {
          const values = pts.filter((p) => p.g === g);
          return {
            g,
            n: values.length,
            r: correlation(values.map((p) => [p.x, p.y])),
          };
        })
        .filter((s) => s.n >= 4 && Number.isFinite(s.r));
      if (byGroup.length > 1)
        summary +=
          " Within groups, " +
          byGroup
            .slice(0, 4)
            .map((s) => s.g + " r = " + s.r.toFixed(2) + " (n=" + s.n + ")")
            .join(", ") +
          ".";
    }
    option = {
      xAxis: { type: date ? "time" : "value", scale: true, name: x },
      yAxis: { type: "value", scale: true, name: y },
      series: groups.map((g) => ({
        name: g,
        type: type === "Time series" ? "line" : "scatter",
        symbol: "rect",
        symbolSize: pts.length > 500 ? 4 : 8,
        itemStyle: { opacity: 0.85 },
        data: pts
          .filter((p) => p.g === g)
          .map((p) => [p.x, p.y])
          .sort((a, b) => a[0] - b[0]),
      })),
    };
  }
  return {
    option,
    title,
    summary:
      summary +
      " " +
      pts.length +
      " used · " +
      (rows.length - pts.length) +
      " excluded.",
  };
}
export function Analysis({
  rows,
  config,
  set,
  light,
  mode,
}: {
  rows: Row[];
  config: Config;
  set: (x: Config) => void;
  light: boolean;
  mode: string;
}) {
  const meta = columns(rows),
    numbers = meta.filter((c) => c.numeric).map((c) => c.name),
    { x, y, group, kind } = config;
  const [method, change] = useState("Linear regression"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [model, result] = useState<Awaited<ReturnType<typeof fit>>>(),
    [sim, simulation] = useState<ReturnType<typeof bootstrap>>();
  const trend = mode === "Explore",
    simulate = mode === "Simulation";
  const details = describe(rows, config);
  function update(c: Partial<Config>) {
    set({ ...config, ...c });
    result(undefined);
    simulation(undefined);
    fail("");
  }
  async function run() {
    wait(true);
    fail("");
    try {
      if (simulate) simulation(bootstrap(rows, y, group));
      else result(await fit(rows, x, y, group, method));
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  const bins = sim && histogram(sim.values);
  if (!numbers.length)
    return (
      <article>
        These records have no usable numeric measure yet. Review missing values
        and unit labels in Quality.
      </article>
    );
  return (
    <article>
      {!trend && !group && (
        <p className="note">
          Row-level analysis assumes independent observations. If measurements
          repeat, choose a grouping field below.
        </p>
      )}
      <div className="flex">
        <h2>
          {trend
            ? details.title
            : simulate
              ? "Bootstrap the mean"
              : "Predict a measurement"}
        </h2>
        <span className="spacer" />
        <small>{rows.length} records</small>
      </div>
      <fieldset disabled={busy} className="controls">
        {trend ? (
          <Select
            label="Chart"
            value={kind}
            list={[
              "Auto",
              "Scatter",
              "Time series",
              "Group means",
              "Distribution",
            ]}
            onChange={(kind) => update({ kind })}
          />
        ) : (
          !simulate && (
            <Select
              label="Estimator"
              value={method}
              list={["Linear regression", "Random forest"]}
              onChange={(v) => {
                change(v);
                update({});
              }}
            />
          )
        )}
        {!simulate &&
          (!trend || !["Group means", "Distribution"].includes(kind)) && (
            <Select
              label={trend ? "Horizontal" : "Predictor"}
              value={x}
              list={meta
                .filter((c) => c.numeric || (trend && c.date))
                .map((c) => c.name)}
              empty="Choose field"
              onChange={(x) => update({ x })}
            />
          )}
        <Select
          label={trend || simulate ? "Measure" : "Target"}
          value={y}
          list={numbers}
          onChange={(y) => update({ y })}
        />
        {(!trend || kind !== "Distribution") && (
          <Select
            label={
              trend ? "Color by" : simulate ? "Resample by" : "Hold out by"
            }
            value={group}
            list={meta.map((c) => c.name)}
            empty={trend ? "None" : "Individual rows"}
            onChange={(group) => update({ group })}
          />
        )}
        {!trend && (
          <button className="primary" onClick={run}>
            <Play size={15} />
            {simulate ? "Run 1,000 draws" : "Fit model"}
          </button>
        )}
      </fieldset>
      {trend && (
        <>
          {details.option && <Chart light={light} option={details.option} />}
          <p className="note">
            <Info size={17} />
            {details.summary}
          </p>
        </>
      )}
      {!trend && (
        <p>
          {simulate
            ? "Resample whole groups with replacement to estimate how the mean varies. The percentile interval relies on independent units. Few groups can make it unreliable."
            : "Evaluate on the last 20% of distinct groups in input order, rounded up. Compare mean absolute error (MAE) against predicting the training mean. Choose a sample ID or lab to keep related records together. This is exploratory, not a validated forecast."}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {model && (
        <>
          <div className="metrics">
            {[
              ["Test MAE", fmt(model.mae)],
              ["Baseline MAE", fmt(model.baseline)],
              ["Train / test", model.train + " / " + model.test],
              ["Excluded", model.excluded],
            ].map(([l, v]) => (
              <div key={l}>
                <small>{l}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <Chart
            light={light}
            option={{
              xAxis: { name: "Observed", type: "value", scale: true },
              yAxis: { name: "Predicted", type: "value", scale: true },
              series: [
                {
                  type: "scatter",
                  name: "Held-out predictions",
                  data: model.predictions.map((p) => [p.y, p.predicted]),
                },
                {
                  type: "line",
                  symbol: "none",
                  name: "Perfect fit",
                  lineStyle: { type: "dashed" },
                  data: [
                    Math.min(...model.predictions.map((p) => p.y)),
                    Math.max(...model.predictions.map((p) => p.y)),
                  ].map((v) => [v, v]),
                },
              ],
            }}
          />
          <p>
            {model.description} ·{" "}
            {model.mae < model.baseline ? "Lower" : "No lower"} error than
            baseline on this split.
          </p>
        </>
      )}
      {sim && bins && (
        <>
          <h3>
            95% percentile interval · {fmt(sim.low)} to {fmt(sim.high)}
          </h3>
          <p>
            {sim.units} resampling units · {sim.n} observations ·{" "}
            {rows.length - sim.n} excluded · seed 73
          </p>
          <Chart
            light={light}
            option={{
              xAxis: {
                name: "Mean · bin start",
                type: "category",
                data: bins.labels,
              },
              yAxis: { name: "Draws", type: "value" },
              series: [
                { name: "Simulated means", type: "bar", data: bins.values },
              ],
            }}
          />
        </>
      )}
      {(sim || model) && (
        <button
          onClick={() =>
            save(
              "numa-analysis.json",
              JSON.stringify({ config, result: sim || model }),
              "application/json",
            )
          }
        >
          <Download size={16} />
          Download analysis
        </button>
      )}
    </article>
  );
}
