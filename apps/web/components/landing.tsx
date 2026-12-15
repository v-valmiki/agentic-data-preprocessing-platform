"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  FlaskConical,
  Braces,
  FileSpreadsheet,
  FileText,
  Table2,
  FileJson,
  Database,
  Plus,
  Check,
  Layers3,
} from "lucide-react";
import { active } from "@/lib/accounts";
import { demo } from "@/lib/lab";
import DataBlocks from "./data-blocks";

const formats = [
  ["CSV", Table2],
  ["TSV", FileText],
  ["XLSX", FileSpreadsheet],
  ["JSON", Braces],
  ["JSONL", FileJson],
  ["Parquet", Database],
] as const;
const steps = [
  [
    "Bring files together",
    "Stack readings from multiple instruments or match metadata to measurements by sample ID. Keep the source of every row.",
  ],
  [
    "Review changes",
    "Align column names and convert compatible units. Inspect the affected records before you apply a change.",
  ],
  [
    "Explore the results",
    "Compare labs on one chart, test a model on held-out groups or run a bootstrap simulation. Export the results when you’re ready.",
  ],
];
const faq = [
  [
    "Can I try Numa without an account?",
    "Yes. Try the sample study as a guest to explore 84 measurements from three synthetic labs. Your edits stay in the guest workspace in this browser.",
  ],
  [
    "Where are my files stored?",
    "Numa processes your files in this browser. Local accounts encrypt saved workflows. Guest workflows are visible to anyone using the same browser profile. Export your work before clearing site data.",
  ],
  [
    "Which files can I combine?",
    "Import CSV, TSV, delimited TXT, XLSX, flat JSON, JSONL, NDJSON and Parquet tables. Select up to 16 files totaling 12 MB per batch. The combined table supports up to 30,000 rows and 500,000 cells.",
  ],
  [
    "Can I undo a change?",
    "Yes. Open History in your workspace to restore an earlier table. Numa saves the restored result as another version, so you can still return to your later work.",
  ],
];
const labs = ["North", "West", "East"];
const tones = ["#7aa9ff", "#59d9c6", "#ffb275"];
const example = demo();
function Brand() {
  return (
    <Link className="wordmark" href="/" aria-label="Numa home">
      <span />
      Numa
    </Link>
  );
}
function Study({ step }: { step: number }) {
  return (
    <div className="study" key={step}>
      <div className="studyTitle">
        <Layers3 size={17} /> Material strength study <small>Sample data</small>
      </div>
      {step === 0 ? (
        <div className="fileFlow">
          {example.sources.map((s, i) => (
            <div key={i}>
              <FileSpreadsheet size={18} color={tones[i]} />
              <b>{s.name}</b>
              <span>28 rows</span>
            </div>
          ))}
          <div className="unified">
            <ArrowDown size={18} />
            Combined table<span>84 rows</span>
          </div>
        </div>
      ) : step === 1 ? (
        <div className="conversion">
          <div className="fix">
            <Check size={16} />
            West · Convert N to kN
          </div>
          <table>
            <thead>
              <tr>
                <th>Sample ID</th>
                <th>Load (N)</th>
                <th>Load (kN)</th>
              </tr>
            </thead>
            <tbody>
              {example.sources[1].rows.slice(0, 5).map((r, i) => (
                <tr key={i}>
                  <td>{r.Sample_ID}</td>
                  <td>{r["Load (N)"]}</td>
                  <td>{example.versions[0].rows[i + 28]["Load (kN)"]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="trend">
          <p>Strength (MPa)</p>
          <svg
            viewBox="0 0 440 205"
            role="img"
            aria-label="Synthetic material strength increases with load across all three labs"
          >
            {[10, 55, 100, 145, 190].map((y) => (
              <path
                key={y}
                d={"M5 " + y + "H436"}
                stroke="#283549"
                strokeDasharray="3 4"
              />
            ))}
            {example.versions[0].rows.map((r, i) => (
              <circle
                key={i}
                cx={9 + (i % 28) * 15.5}
                cy={193 - (Number(r["Strength (MPa)"]) - 24) * 6.5}
                r={3.7}
                fill={tones[Math.floor(i / 28)]}
              />
            ))}
          </svg>
          <div>
            {labs.map((n, i) => (
              <span key={n} style={{ color: tones[i] }}>
                ● {n}
              </span>
            ))}
            <b>Load (kN)</b>
          </div>
        </div>
      )}
    </div>
  );
}
export default function Landing() {
  const [step, setStep] = useState(0),
    [signed, setSigned] = useState(false);
  useEffect(() => {
    const check = () => active().then((account) => setSigned(!!account));
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  const path = signed ? "/dashboard" : "/sign-in";
  return (
    <div className="landing">
      <header className="cap">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main">
            <a href="#workflow">How it works</a>
            <a href="#formats">File formats</a>
            <a href="#faq">FAQ</a>
          </nav>
          <Link className="enter" href={path}>
            {signed ? "Dashboard" : "Sign in"} <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <main>
        <div className="introZone">
          <section className="wrap opening" aria-labelledby="landingTitle">
            <div className="pitch">
              <div className="kicker">
                <i />
                Lab data workspace
              </div>
              <h1 id="landingTitle">
                Many files.
                <br />
                <span>One dataset.</span>
              </h1>
              <p>
                Combine files from different labs, standardize units, and
                explore trends in a single workspace.
              </p>
              <div className="actions">
                <Link className="start" href={path}>
                  {signed ? "Open dashboard" : "Get started"}
                  <ArrowRight size={18} />
                </Link>
                <Link href="/workspace?document=example&sample=1">
                  <FlaskConical size={17} />
                  Try sample data
                </Link>
              </div>
            </div>
            <DataBlocks />
          </section>
        </div>
        <section
          className="formats"
          id="formats"
          aria-label="Supported file formats"
        >
          <div className="wrap">
            <span>File formats</span>
            <div>
              {formats.map(([name, Icon]) => (
                <b key={name}>
                  <Icon size={21} strokeWidth={1.5} />
                  {name}
                </b>
              ))}
            </div>
          </div>
        </section>
        <section className="wrap walkthrough" id="workflow">
          <div className="kicker">
            <i />
            How it works
          </div>
          <h2>From raw files to results.</h2>
          <div className="walkbody">
            <div className="steps">
              {steps.map(([name, desc], i) => (
                <button
                  aria-pressed={step === i}
                  onClick={() => setStep(i)}
                  key={name}
                >
                  <span>0{i + 1}</span>
                  <div>
                    <strong>{name}</strong>
                    {step === i && <p>{desc}</p>}
                  </div>
                  <ArrowUpRight size={19} />
                </button>
              ))}
            </div>
            <Study step={step} />
          </div>
        </section>
        <section id="faq" className="wrap faq">
          <h2>Questions</h2>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <Link href={path}>
          {signed ? "Open dashboard" : "Sign in to Numa"}{" "}
          <ArrowRight size={16} />
        </Link>
      </footer>
    </div>
  );
}
