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
  names = {},
}: {
  label: string;
  value: string;
  list: string[];
  onChange: (v: string) => void;
  empty?: string;
  names?: Record<string, string>;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {list.map((v) => (
          <option key={v} value={v}>
            {names[v] ?? v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Chart({
  option,
  light,
  small = false,
}: {
  option: EChartsOption;
  light: boolean;
  small?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null),
    instance = useRef<ECharts | null>(null);
  useEffect(() => {
    let disposed = false,
      observer: ResizeObserver | undefined;
    Promise.all([
      import("echarts"),
      // Labels are measured once, so the font has to be ready first.
      document.fonts.load("13px NumaGeist").catch(() => null),
    ]).then(([ec]) => {
      if (disposed || !el.current) return;
      const plot = ec.init(el.current, undefined, { renderer: "svg" });
      instance.current = plot;
      const ink = light ? "#465467" : "#a2acbd",
        line = light ? "#d9dfe9" : "#2a3242";
      const axis = {
        axisLabel: { color: ink, hideOverlap: true, fontSize: 13 },
        nameTextStyle: { color: ink, fontSize: 14 },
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
          fontFamily: "NumaGeist, Arial, sans-serif",
          fontSize: 13,
          color: ink,
        },
        legend: {
          top: 2,
          left: "center",
          textStyle: { color: ink, fontSize: 14 },
          icon: "rect",
          itemWidth: 9,
          itemHeight: 9,
          type: "scroll",
        },
        grid: small
          ? { top: 34, bottom: 50, left: 62, right: 14 }
          : { top: 53, bottom: 65, left: 78, right: 30 },
        tooltip: { trigger: "item", renderMode: "richText" },
        dataZoom: [{ type: "inside", zoomOnMouseWheel: "ctrl" }],
        ...option,
        xAxis: { ...axis, ...option.xAxis },
        yAxis: { ...axis, nameGap: small ? 42 : 52, ...option.yAxis },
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
  }, [option, light, small]);
  return (
    <div className={"plot" + (small ? " small" : "")}>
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
const short = (n: number) =>
  n.toLocaleString("en-US", { maximumSignificantDigits: 3 });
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
          ? y +
            (Math.abs(r) < 0.1
              ? " shows almost no link with "
              : r > 0
                ? " tends to rise with "
                : " tends to fall as ") +
            x +
            (r <= -0.1 ? " rises" : "") +
            (Math.abs(r) < 0.1
              ? ""
              : ". The link is " +
                (Math.abs(r) >= 0.7
                  ? "strong"
                  : Math.abs(r) >= 0.4
                    ? "moderate"
                    : "weak")) +
            " (r = " +
            r.toFixed(2) +
            ", where 1 or −1 is a perfect line and 0 is no link)." +
            (Math.abs(r) < 0.1
              ? ""
              : " That doesn’t prove one causes the other.")
          : "The values barely change, so there is no link to measure.";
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
          " By group: " +
          byGroup
            .slice(0, 4)
            .map((s) => s.g + " " + s.r.toFixed(2))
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
      " rows shown, " +
      (rows.length - pts.length) +
      " skipped.",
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
        There’s no column of numbers to chart yet. Open Check to see what each
        column contains.
      </article>
    );
  return (
    <article>
      {!trend && !group && (
        <p className="note">
          If the same person or sample appears in several rows, choose the
          column that identifies them under “Group rows by”.
        </p>
      )}
      <div className="flex">
        <h2>
          {trend
            ? details.title
            : simulate
              ? "Estimate an average"
              : "Predict one column from another"}
        </h2>
        <span className="spacer" />
        <small>{rows.length} rows</small>
      </div>
      <fieldset disabled={busy} className="controls">
        {trend ? (
          <Select
            label="Chart type"
            names={{
              Auto: "Choose for me",
              Scatter: "Dots",
              "Time series": "Line over time",
              "Group means": "Average per group",
              Distribution: "Spread of values",
            }}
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
              label="Method"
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
              label={trend ? "Left to right" : "Use this column"}
              value={x}
              list={meta
                .filter((c) => c.numeric || (trend && c.date))
                .map((c) => c.name)}
              empty="Choose a column"
              onChange={(x) => update({ x })}
            />
          )}
        <Select
          label={
            trend
              ? "Bottom to top"
              : simulate
                ? "Average of"
                : "To predict this"
          }
          value={y}
          list={numbers}
          onChange={(y) => update({ y })}
        />
        {(!trend || kind !== "Distribution") && (
          <Select
            label={trend ? "Color by" : "Group rows by"}
            value={group}
            list={meta.map((c) => c.name)}
            empty={trend ? "None" : "Individual rows"}
            onChange={(group) => update({ group })}
          />
        )}
        {!trend && (
          <button className="primary" onClick={run}>
            <Play size={15} />
            {simulate ? "Estimate" : "Predict"}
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
            ? "Your data is only a sample, so its average could have come out differently. Numa redraws the groups 1,000 times to show how much it might move. With only a few groups, treat the answer as rough."
            : "Numa hides the last fifth of the groups, learns from the rest, then predicts the hidden ones. If it misses by less than simple guessing, the pattern holds up. Use this to explore, not to make decisions about people."}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {model && (
        <>
          <div className="metrics">
            {[
              ["Average miss", short(model.mae)],
              ["Miss if only guessing", short(model.baseline)],
              ["Rows learned / tested", model.train + " / " + model.test],
              ["Rows skipped", model.excluded],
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
              xAxis: { name: "Actual", type: "value", scale: true },
              yAxis: { name: "Predicted", type: "value", scale: true },
              series: [
                {
                  type: "scatter",
                  symbol: "rect",
                  symbolSize: 8,
                  name: "Predictions",
                  data: model.predictions.map((p) => [p.y, p.predicted]),
                },
                {
                  type: "line",
                  symbol: "none",
                  name: "Perfect prediction",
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
            {model.mae < model.baseline
              ? "Better than guessing. "
              : "No better than guessing. "}
            {group &&
              model.heldOut.length < 4 &&
              "Numa never saw " +
                model.heldOut.join(", ") +
                " while learning. "}
            The closer the squares sit to the dashed line, the better. Method:{" "}
            {model.description}
          </p>
        </>
      )}
      {sim && bins && (
        <>
          <h3>
            The average is likely between {short(sim.low)} and {short(sim.high)}
          </h3>
          <p>
            95% range, from {sim.units} groups and {sim.n} rows.{" "}
            {rows.length - sim.n} rows had no number and were skipped.
          </p>
          <Chart
            light={light}
            option={{
              xAxis: {
                name: "Possible average",
                type: "category",
                data: bins.labels,
              },
              yAxis: { name: "Times it came up", type: "value" },
              series: [
                { name: "Possible averages", type: "bar", data: bins.values },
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
          Download these results
        </button>
      )}
    </article>
  );
}
