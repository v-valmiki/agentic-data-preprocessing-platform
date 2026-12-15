import { useState } from "react";
import { Upload, ArrowRight, X, FileSpreadsheet } from "lucide-react";
import {
  combine,
  keys,
  type Source,
  type Row,
} from "@/lib/lab";
import { exampleSources } from "@/lib/sample";
import { suggestUnits } from "@/lib/units";
import { readFile } from "@/lib/files";
import { errorMessage } from "@/lib/statistics";
import { Select } from "./analysis";
export function Importer({
  practice = false,
  existing,
  close,
  commit,
}: {
  practice?: boolean;
  existing: Row[];
  close: () => void;
  commit: (sources: Source[], rows: Row[], recipe: unknown) => void;
}) {
  const [skip, offset] = useState(0);
  const [sources, set] = useState<Source[]>(() =>
      practice ? exampleSources() : [],
    ),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [mode, method] = useState<"Stack" | "Lookup">("Stack"),
    [key, choose] = useState("");
  async function read(files: File[]) {
    if (!files.length || busy) return;
    wait(true);
    fail("");
    try {
      if (files.length > 16 || files.reduce((s, f) => s + f.size, 0) > 12000000)
        throw Error("Select up to 16 files and 12 MB per batch.");
      const next: Source[] = [];
      for (const f of files) {
        try {
          next.push(
            ...(await readFile(f, skip)).map((s) => ({
              ...s,
              skip: /\.(csv|tsv|txt|xlsx)$/i.test(f.name) ? skip : 0,
            })),
          );
        } catch (e) {
          throw Error(f.name + " · " + errorMessage(e));
        }
      }
      if (!next.length) throw Error("No populated sheets.");
      set([...sources, ...next]);
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  const targets = sources.map((s) => Object.values(s.map).map((c) => c.trim()));
  const shared = (existing.length ? keys(existing) : targets[0] || []).filter(
    (c) => targets.at(-1)?.includes(c),
  );
  let preview: ReturnType<typeof combine> | undefined,
    problem = "";
  if (sources.length)
    try {
      preview = combine(sources, mode, key, existing);
    } catch (e) {
      problem = errorMessage(e);
    }
  function modify(i: number, part: "map" | "scale", h: string, v: string) {
    set(
      sources.map((s, j) =>
        i === j ? { ...s, [part]: { ...s[part], [h]: v } } : s,
      ),
    );
  }
  return (
    <div
      className="veil"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Combine sources"
        className="dialog"
      >
        <div className="flex">
          <h1>
            {practice
              ? "Combine three hospitals"
              : existing.length
                ? "Add to current version"
                : "New workspace"}
          </h1>
          <button className="spacer" aria-label="Close import" onClick={close}>
            <X />
          </button>
        </div>
        {practice && (
          <p className="hint">
            Three synthetic hospital exports are ready. North and East report
            glucose in mg/dL. West uses mmol/L. Select the alignment suggestion
            below, then check for 89 rows and one glucose field. The other
            faults are waiting in the workspace.
          </p>
        )}
        <p>
          Choose tables with a single header row. Keep IDs as text. Files stay
          in this browser.
        </p>
        <details>
          <summary>Instrument headers</summary>
          <label>
            Skip introductory lines before the header in the next delimited
            files or populated rows in each Excel sheet
            <input
              aria-label="Skip introductory rows"
              type="number"
              min="0"
              max="100"
              value={skip}
              onChange={(e) =>
                offset(
                  Math.min(
                    100,
                    Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  ),
                )
              }
            />
          </label>
          <small>
            Skipped metadata stays in the original file. Preserve the original
            separately.
          </small>
        </details>
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            read([...e.dataTransfer.files]);
          }}
        >
          <Upload />
          {busy ? "Reading files…" : "Drop files or browse"}
          <small>
            CSV, TSV, TXT, XLSX, JSON, JSONL, NDJSON, Parquet · 12 MB per batch
          </small>
          <input
            type="file"
            aria-label="Choose files"
            multiple
            disabled={busy}
            accept=".csv,.tsv,.txt,.xlsx,.json,.jsonl,.ndjson,.parquet"
            onChange={(e) => {
              read(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {sources.length > 0 && (
          <>
            <div className="controls">
              <Select
                label="Combine by"
                list={["Stack", "Lookup"]}
                value={mode}
                onChange={(m) => {
                  method(m as typeof mode);
                  choose("");
                }}
              />
              {mode === "Lookup" && (
                <Select
                  label="Shared ID"
                  list={shared}
                  empty="Choose a key"
                  value={key}
                  onChange={choose}
                />
              )}
            </div>
            <p>
              {mode === "Stack"
                ? "Append records. Identical target names share a column. Other fields stay separate."
                : "Enrich the first table with one unique lookup per key. All left rows survive."}{" "}
              Check units before aligning names. Multipliers are for
              proportional conversions only, such as glucose in mmol/L × 18.0156 → mg/dL.
            </p>
            {suggestUnits(sources, keys(existing)).map(
              ({ index, h, target, factor }) => (
                <button
                  className="suggest"
                  key={index + h}
                  onClick={() =>
                    set(
                      sources.map((s, i) =>
                        i === index
                          ? {
                              ...s,
                              map: { ...s.map, [h]: target },
                              scale: { ...s.scale, [h]: String(factor) },
                            }
                          : s,
                      ),
                    )
                  }
                >
                  Align {sources[index].name} · {h} × {factor} → {target}
                </button>
              ),
            )}
            {existing.length > 0 && (
              <small>Current fields · {keys(existing).join(", ")}</small>
            )}
            {sources.map((s, i) => (
              <details key={i} open>
                <summary>
                  <FileSpreadsheet size={15} /> {s.name} · {s.rows.length} rows
                </summary>
                <div className="mapping">
                  <small>Original</small>
                  <small>First example</small>
                  <small>Target field</small>
                  <small>Multiply by</small>
                  {s.headers.map((h) => (
                    <div key={h} style={{ display: "contents" }}>
                      <span>{h}</span>
                      <span>{s.rows[0][h] || "—"}</span>
                      <input
                        aria-label={s.name + " " + h + " target"}
                        value={s.map[h]}
                        onChange={(e) => modify(i, "map", h, e.target.value)}
                      />
                      <input
                        aria-label={s.name + " " + h + " multiplier"}
                        value={s.scale[h] ?? "1"}
                        onChange={(e) => modify(i, "scale", h, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <button onClick={() => set(sources.filter((_, j) => i !== j))}>
                  Remove source
                </button>
              </details>
            ))}
            {problem && <p role="alert">{problem}</p>}
            {preview && (
              <>
                <h3>
                  Preview · {preview.rows.length} rows ·{" "}
                  {keys(preview.rows).length} fields
                </h3>
                {mode === "Lookup" && (
                  <p>
                    {preview.unmatched} unmatched measurements ·{" "}
                    {preview.unused} unused lookup keys
                  </p>
                )}
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {keys(preview.rows).map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ...new Map(
                          preview.rows.map((r) => [r["Source file"], r]),
                        ).values(),
                      ]
                        .slice(0, 8)
                        .map((r, i) => (
                          <tr key={i}>
                            {keys(preview!.rows).map((h) => (
                              <td key={h}>{r[h] ?? "—"}</td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <button
                  disabled={busy}
                  className="primary full"
                  onClick={() =>
                    commit(sources, preview!.rows, {
                      mode,
                      key,
                      sources: sources.map((s) => ({
                        name: s.name,
                        skip: s.skip,
                        map: s.map,
                        scale: s.scale,
                      })),
                    })
                  }
                >
                  Confirm mappings and combine <ArrowRight size={16} />
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
