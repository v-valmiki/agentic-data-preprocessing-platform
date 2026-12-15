import { a1c, mean, problems } from "@/lib/sample";
import type { Row, Step } from "@/lib/lab";

// The sample study's checklist. Every count is read from the current table.
export function CaseFile({
  rows,
  review,
  test,
}: {
  rows: Row[];
  review: (step: Step) => void;
  test: () => void;
}) {
  const left = problems.map((p) => p.open(rows));
  const next = left.findIndex((n) => n > 0);
  const fixed = left.filter((n) => !n).length;
  const average = mean(rows, a1c);
  return (
    <details className="case" open>
      <summary>
        Case file: three hospitals, one question
        <span>
          {fixed} of {problems.length} fixed
        </span>
      </summary>
      <div>
        <section>
          <p>
            Does an A1C result mean the same average glucose at every hospital?
            Three sites measured 28 participants each and sent their files. The
            question takes a minute to answer. Getting the files to agree is the
            real work.
          </p>
          <dl>
            <div>
              <dt>Rows in the table</dt>
              <dd>{rows.length}</dd>
              <small>84 people took part</small>
            </div>
            <div>
              <dt>Average A1C right now</dt>
              <dd data-wrong={average < 3}>{average.toFixed(1)}%</dd>
              <small>
                {average < 3 ? "Not possible in a person" : "Plausible"}
              </small>
            </div>
          </dl>
          <small>
            Synthetic data with planted faults, based on{" "}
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
                <small>
                  {left[i]
                    ? p.detail
                    : "Fixed. The earlier version is in History."}
                </small>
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
                <b>Now the question can be asked</b>
                <small>
                  Hide one hospital from the model and see if the others predict
                  it.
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
