"use client";

import { useRef, useState, type CSSProperties } from "react";
import { num } from "@/lib/lab";
import { a1c, cleanDemo, glucose, glucoseWest, sites } from "@/lib/sample";
import { fit } from "@/lib/statistics";
import { tones } from "./character-pile";

// The same rows, units and model code the workspace uses.
const book = cleanDemo();
const rows = book.versions
  .at(-1)!
  .rows.filter((r) => Number.isFinite(num(r[a1c])));
const west = new Map(
  book.sources[1].rows.map((r) => [r["Sample_ID"], num(r[glucoseWest])]),
);
const points = rows.map((r) => ({
  lab: sites.indexOf(r.Site),
  sugar: num(r[glucose]),
  recorded: west.get(r["Sample ID"]) ?? num(r[glucose]),
  result: num(r[a1c]),
}));
const box = { left: 46, right: 626, top: 16, bottom: 372 };
const up = (percent: number) =>
  box.bottom - ((percent - 4) / 7) * (box.bottom - box.top);
const tone = (color?: string) =>
  ({ "--tone": color ?? "#f6f8ff" }) as CSSProperties;
type Model = Awaited<ReturnType<typeof fit>>;

export default function LabBench({ open }: { open: string }) {
  const [files, setFiles] = useState([true, true, true]),
    [converted, convert] = useState(false),
    [hidden, hide] = useState(-1),
    [model, setModel] = useState<Model | null>(null);
  const asked = useRef(-1);
  const count = files.filter(Boolean).length;
  const mixed = files[1] && !converted;
  const ready = count === 3 && converted;
  const most = mixed && count === 1 ? 16 : 280;
  const people = points.filter((p) => files[p.lab]).length;
  const across = (sugar: number) =>
    box.left + (sugar / most) * (box.right - box.left);

  async function hold(lab: number) {
    asked.current = lab;
    hide(lab);
    setModel(null);
    if (lab < 0) return;
    // fit() holds out the last group it meets, so put that lab last.
    const order = [
      ...rows.filter((r) => r.Site !== sites[lab]),
      ...rows.filter((r) => r.Site === sites[lab]),
    ];
    const result = await fit(
      order,
      glucose,
      a1c,
      "Site",
      "Linear regression",
    );
    if (asked.current === lab) setModel(result);
  }

  let ends: Model["predictions"] = [];
  if (model) {
    const sorted = [...model.predictions].sort((a, b) => a.x - b.x);
    ends = [sorted[0], sorted[sorted.length - 1]];
  }
  let verdict = "Same unit, same trend. Now the hospitals can be compared.";
  if (!count) verdict = "An empty chart. Very tidy, not very useful. Add a file.";
  else if (model)
    verdict = `The model never saw ${sites[hidden]}, and its A1C guesses miss by ${model.mae.toFixed(1)} points on average. Guessing the mean misses by ${model.baseline.toFixed(1)}.`;
  else if (mixed && count > 1)
    verdict =
      "West reports mmol/L, so its numbers are 18 times smaller. Pasted together, its patients look dangerously low on sugar.";
  else if (mixed)
    verdict =
      "West looks fine on its own. The trouble starts when it meets the others.";
  else if (count === 1) verdict = "One hospital, one trend. Add the others to compare.";

  return (
    <div className="bench">
      <div className="dials">
        <section>
          <h3>Bring files together</h3>
          <p>
            Stack the results from each hospital. Every row remembers which file
            it came from.
          </p>
          <div className="switches" role="group" aria-label="Files on the chart">
            {book.sources.map((s, i) => (
              <button
                key={s.name}
                aria-pressed={files[i]}
                style={tone(tones[i])}
                onClick={() => {
                  setFiles(files.map((on, j) => (i === j ? !on : on)));
                  hold(-1);
                }}
              >
                {s.name.split(" · ")[0]}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>Fix the units</h3>
          <p>Numa spots the mismatch and suggests a conversion. You approve it.</p>
          <div className="switches" role="group" aria-label="Unit for West's glucose">
            {["mmol/L", "mg/dL"].map((unit, i) => (
              <button
                key={unit}
                aria-pressed={converted === !!i}
                disabled={!files[1]}
                style={tone(tones[1])}
                onClick={() => {
                  convert(!!i);
                  hold(-1);
                }}
              >
                West in {unit}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>Test the trend</h3>
          <p>
            {ready
              ? "Hide a whole hospital from the model, then see how well it guesses."
              : "Put all three files in mg/dL first, then hide one from the model."}
          </p>
          <div
            className="switches"
            role="group"
            aria-label="Hospital hidden from the model"
          >
            {["None", ...sites].map((name, i) => (
              <button
                key={name}
                aria-pressed={hidden === i - 1}
                disabled={!ready}
                style={tone(tones[i - 1])}
                onClick={() => hold(i - 1)}
              >
                {name}
              </button>
            ))}
          </div>
        </section>
      </div>
      <figure>
        <svg
          viewBox="0 0 640 418"
          role="img"
          aria-label={`A1C against average glucose for ${people} sample participants`}
        >
          {[5, 6, 7, 8, 9, 10].map((y) => (
            <g key={y}>
              <path d={`M${box.left} ${up(y)}H${box.right}`} />
              <text x={box.left - 10} y={up(y) + 4} textAnchor="end">
                {y}
              </text>
            </g>
          ))}
          {[0, 1, 2, 3, 4].map((t) => (
            <text
              key={t}
              x={across((t * most) / 4)}
              y={box.bottom + 20}
              textAnchor="middle"
            >
              {(t * most) / 4}
            </text>
          ))}
          {points.map((p, i) => {
            const shown = files[p.lab];
            return (
              <rect
                key={i}
                x={-4}
                y={-4}
                width={8}
                height={8}
                stroke={tones[p.lab]}
                strokeWidth={1.5}
                style={{
                  fill: tones[p.lab],
                  fillOpacity: hidden === p.lab ? 0 : 1,
                  opacity: shown ? 1 : 0,
                  transform: `translate(${across(converted ? p.sugar : p.recorded)}px, ${shown ? up(p.result) : -30}px)`,
                  transitionDelay: (i % 28) * 11 + "ms",
                }}
              />
            );
          })}
          {ends.length === 2 && (
            <line
              key={hidden}
              x1={across(ends[0].x)}
              y1={up(ends[0].predicted)}
              x2={across(ends[1].x)}
              y2={up(ends[1].predicted)}
              pathLength={1}
            />
          )}
          <text x={box.left} y={414}>
            Up: A1C (%)
          </text>
          <text x={box.right} y={414} textAnchor="end">
            Across: glucose (
            {mixed
              ? count > 1
                ? "mg/dL, but West in mmol/L"
                : "mmol/L"
              : "mg/dL"}
            )
          </text>
        </svg>
        <figcaption>
          <p aria-live="polite">{verdict}</p>
          <span>{people} synthetic participants</span>
          <a href={open}>Clean the full study</a>
        </figcaption>
      </figure>
    </div>
  );
}
