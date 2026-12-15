"use client";

import { useRef, useState, type CSSProperties } from "react";
import { demo, num } from "@/lib/lab";
import { fit } from "@/lib/statistics";
import { tones } from "./character-pile";

// The same rows, units and model code the workspace uses.
const book = demo();
const rows = book.versions[0].rows;
const labs = ["North", "West", "East"];
const points = rows.map((r, i) => {
  const lab = labs.indexOf(r.Lab),
    kn = num(r["Load (kN)"]);
  return {
    lab,
    kn,
    recorded: lab === 1 ? num(book.sources[1].rows[i - 28]["Load (N)"]) : kn,
    strength: num(r["Strength (MPa)"]),
  };
});
const box = { left: 46, right: 626, top: 16, bottom: 372 };
const up = (mpa: number) =>
  box.bottom - ((mpa - 20) / 38) * (box.bottom - box.top);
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
  const most = mixed ? 8000 : 8;
  const across = (load: number) =>
    box.left + (load / most) * (box.right - box.left);

  async function hold(lab: number) {
    asked.current = lab;
    hide(lab);
    setModel(null);
    if (lab < 0) return;
    // fit() holds out the last group it meets, so put that lab last.
    const order = [
      ...rows.filter((r) => r.Lab !== labs[lab]),
      ...rows.filter((r) => r.Lab === labs[lab]),
    ];
    const result = await fit(
      order,
      "Load (kN)",
      "Strength (MPa)",
      "Lab",
      "Linear regression",
    );
    if (asked.current === lab) setModel(result);
  }

  let ends: Model["predictions"] = [];
  if (model) {
    const sorted = [...model.predictions].sort((a, b) => a.x - b.x);
    ends = [sorted[0], sorted[sorted.length - 1]];
  }
  let verdict = "Same unit, same trend. Now the labs can be compared.";
  if (!count) verdict = "An empty chart. Very tidy, not very useful. Add a file.";
  else if (model)
    verdict = `The model never saw ${labs[hidden]}, and it still lands within ${model.mae.toFixed(1)} MPa on average. Guessing the mean misses by ${model.baseline.toFixed(1)}.`;
  else if (mixed && count > 1)
    verdict =
      "West recorded load in newtons, so its numbers are 1,000 times bigger. Everyone else is the smudge on the left.";
  else if (mixed)
    verdict =
      "West looks fine on its own. The trouble starts when it meets the others.";
  else if (count === 1) verdict = "One lab, one trend. Add the others to compare.";

  return (
    <div className="bench">
      <div className="dials">
        <section>
          <h3>Bring files together</h3>
          <p>
            Stack readings from each lab. Every row remembers which file it came
            from.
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
          <div className="switches" role="group" aria-label="Unit for West's load">
            {["N", "kN"].map((unit, i) => (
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
              ? "Hide a whole lab from the model, then see how well it guesses."
              : "Put all three labs in kN first, then hide one from the model."}
          </p>
          <div
            className="switches"
            role="group"
            aria-label="Lab hidden from the model"
          >
            {["None", ...labs].map((name, i) => (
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
          aria-label={`Strength against load for ${count * 28} sample rows`}
        >
          {[20, 30, 40, 50].map((y) => (
            <g key={y}>
              <path d={`M${box.left} ${up(y)}H${box.right}`} />
              <text x={box.left - 10} y={up(y) + 4} textAnchor="end">
                {y}
              </text>
            </g>
          ))}
          {[0, 2, 4, 6, 8].map((t) => (
            <text
              key={t}
              x={across((t * most) / 8)}
              y={box.bottom + 20}
              textAnchor="middle"
            >
              {((t * most) / 8).toLocaleString("en-US")}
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
                  transform: `translate(${across(converted ? p.kn : p.recorded)}px, ${shown ? up(p.strength) : -30}px)`,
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
            Up: strength (MPa)
          </text>
          <text x={box.right} y={414} textAnchor="end">
            Across: load (
            {mixed ? (count > 1 ? "kN, but West in N" : "N") : "kN"})
          </text>
        </svg>
        <figcaption>
          <p aria-live="polite">{verdict}</p>
          <span>{count * 28} rows of sample data</span>
          <a href={open}>Open this study</a>
        </figcaption>
      </figure>
    </div>
  );
}
