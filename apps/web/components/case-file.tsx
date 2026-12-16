import { a1c, mean, problems } from "@/lib/sample";
import type { Row, Step } from "@/lib/lab";

// The sample study's checklist. Every count is read from the current table.
export function CaseFile({
  rows,
  review,
  ask,
  test,
}: {
  rows: Row[];
  review: (step: Step) => void;
  ask: (request: string) => void;
  test: () => void;
}) {
  const left = problems.map((p) => p.open(rows));
  const next = left.findIndex((n) => n > 0);
  const fixed = left.filter((n) => !n).length;
  const average = mean(rows, a1c);
  return (
    <details className="case" data-tour="case" open>
      <summary>
        Practice study: clean up three hospital files
        <span>
          {fixed} of {problems.length} fixed
        </span>
      </summary>
      <div>
        <section>
          <p>
            Three hospitals gave 28 people each the same two blood tests.
            Glucose is blood sugar. A1C reflects average blood sugar over about
            three months, so the two should rise together.{" "}
            {next < 0
              ? "Now that the files match, they do."
              : "The files don’t match, so right now the numbers make no sense."}
          </p>
          <p className="how">
            {next < 0 ? (
              "All five problems are fixed. Every earlier version is still in History."
            ) : (
              <>
                <b>What to do:</b> ask Numa to fix everything and approve its
                plan, or press Review fix to go one at a time.
              </>
            )}
          </p>
          {next >= 0 && (
            <button
              className="primary"
              onClick={() =>
                ask("Clean this up, then chart A1C against glucose by site")
              }
            >
              Ask Numa to fix this
            </button>
          )}
          <dl>
            <div>
              <dt>Rows in the table</dt>
              <dd>{rows.length}</dd>
              <small>Should be 84, one per person</small>
            </div>
            <div>
              <dt>Average A1C</dt>
              <dd data-wrong={average < 3}>{average.toFixed(1)}%</dd>
              <small>
                {average < 3
                  ? "Impossible. Below zero"
                  : "Believable for this group"}
              </small>
            </div>
          </dl>
          <small>
            Made-up data with planted mistakes, based on{" "}
            <a
              href="https://doi.org/10.1093/jamia/ocac054"
              target="_blank"
              rel="noreferrer"
            >
              unit mismatches in a 55-partner research network
            </a>{" "}
            and the{" "}
            <a
              href="https://doi.org/10.2337/dc08-0545"
              target="_blank"
              rel="noreferrer"
            >
              published A1C formula
            </a>
            . Not medical guidance.
          </small>
        </section>
        <ol>
          {problems.map((p, i) => (
            <li key={p.title} data-done={!left[i]}>
              <span aria-hidden="true">{left[i] ? "[ ]" : "[x]"}</span>
              <div>
                <b>{p.title}</b>
                {i === next && <small>{p.detail}</small>}
              </div>
              {i === next && (
                <button className="primary" onClick={() => review(p.step)}>
                  Review fix
                </button>
              )}
            </li>
          ))}
          {next < 0 && (
            <li>
              <span aria-hidden="true">&gt;</span>
              <div>
                <b>Do the hospitals agree now?</b>
                <small>
                  Use two hospitals to predict the third one’s results.
                </small>
              </div>
              <button className="primary" onClick={test}>
                Test it
              </button>
            </li>
          )}
        </ol>
      </div>
    </details>
  );
}
