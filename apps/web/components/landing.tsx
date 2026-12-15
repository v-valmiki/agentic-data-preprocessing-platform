"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { active } from "@/lib/accounts";
import { exampleSources } from "@/lib/sample";
import CharacterPile, { shapes, type Pile, type Shape } from "./character-pile";
import DigitField from "./digit-field";
import LabBench from "./lab-bench";

const formats = ["CSV", "TSV", "XLSX", "JSON", "JSONL", "Parquet"];
const sources = exampleSources();
const study = "/workspace?document=example&sample=1";
const faq = [
  [
    "Can I try Numa without an account?",
    "Yes. Try the sample study as a guest. Three hospitals sent synthetic results with mixed units, repeated rows and odd codes for missing values, and you clean them up. Your edits stay in the guest workspace in this browser.",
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
function Brand() {
  return (
    <Link className="wordmark" href="/" aria-label="Numa home">
      <span />
      Numa
    </Link>
  );
}
function Choice({
  label,
  options,
  value,
  pick,
}: {
  label: string;
  options: readonly string[];
  value: string;
  pick: (option: string) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      {options.map((name) => (
        <button
          key={name}
          aria-pressed={value === name}
          onClick={() => pick(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
export default function Landing() {
  const [signed, setSigned] = useState(false),
    [shape, setShape] = useState<Shape>("Messy"),
    [moving, setMoving] = useState(true);
  const pile = useRef<Pile | null>(null),
    opening = useRef(0);
  useEffect(() => {
    const check = () => active().then((account) => setSigned(!!account));
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  const arrange = useCallback((next: Shape) => {
    window.clearTimeout(opening.current);
    setShape(next);
    pile.current?.arrange(next);
  }, []);
  // The files rain in, then tour the shapes until someone takes over.
  const ready = useCallback(
    (made: Pile) => {
      pile.current = made;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (still) setMoving(false);
      window.clearTimeout(opening.current);
      const tour = (i: number) => {
        arrange(shapes[i % shapes.length]);
        if (!still) opening.current = window.setTimeout(() => tour(i + 1), 8000);
      };
      opening.current = window.setTimeout(() => tour(0), still ? 0 : 2600);
    },
    [arrange],
  );
  useEffect(() => () => window.clearTimeout(opening.current), []);
  const path = signed ? "/dashboard" : "/sign-in";
  return (
    <div className="landing">
      <DigitField moving={moving} />
      <header className="cap">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main">
            <a href="#workflow">How it works</a>
            <a href="#formats">File formats</a>
            <a href="#faq">FAQ</a>
          </nav>
          <Link className="plain" href={path}>
            {signed ? "Dashboard" : "Sign in"}
          </Link>
        </div>
      </header>
      <main>
        <section className="hero" aria-labelledby="landingTitle">
          <div className="stage">
            <CharacterPile sources={sources} ready={ready} />
            <div className="wrap pitch">
              <h1 id="landingTitle">
                <span data-on={shape === "Messy"}>Many files.</span>
                <br />
                <span data-on={shape !== "Messy"}>One dataset.</span>
              </h1>
              <p>
                Combine files from different labs, standardize units, and
                explore trends in a single workspace.
              </p>
              <div className="actions">
                <Link className="start" href={path}>
                  {signed ? "Open dashboard" : "Get started"}
                </Link>
                <Link href={study}>Try sample data</Link>
              </div>
            </div>
          </div>
          <div className="shelf" id="formats">
            <div className="wrap">
              <div
                className="toss"
                role="group"
                aria-label="Supported file formats"
              >
                <span>toss in a</span>
                {formats.map((name) => (
                  <button
                    key={name}
                    disabled={!moving}
                    onClick={(e) => {
                      const box = e.currentTarget.getBoundingClientRect();
                      pile.current?.toss(
                        "." + name.toLowerCase(),
                        box.left + box.width / 2,
                      );
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <Choice
                label="shape"
                options={["Messy", ...shapes]}
                value={shape}
                pick={(next) => arrange(next as Shape)}
              />
              <Choice
                label="motion"
                options={["Off", "On"]}
                value={moving ? "On" : "Off"}
                pick={(next) => {
                  window.clearTimeout(opening.current);
                  setMoving(next === "On");
                  pile.current?.move(next === "On");
                }}
              />
            </div>
          </div>
        </section>
        <section className="wrap walkthrough" id="workflow">
          <h2>Three hospitals walk into a spreadsheet.</h2>
          <p className="lead">
            They ran the same blood tests, but one of them used a different
            unit. Large research networks run into this too. Go ahead and sort
            it out.
          </p>
          <LabBench open={study} />
        </section>
        <section id="faq" className="faq">
          <div className="wrap">
            <h2>Fair questions</h2>
            <div>
              {faq.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <Brand />
          <Link className="plain" href={path}>
            {signed ? "Open dashboard" : "Sign in to Numa"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
