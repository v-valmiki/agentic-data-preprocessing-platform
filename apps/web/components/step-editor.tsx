import { useEffect, useRef } from "react";
import { previewSteps } from "@/lib/agent/findings";
import {
  cleaning,
  dataFields,
  globalOps,
  type Row,
  type Step,
} from "@/lib/lab";
import { Select } from "./analysis";

const meaning: Partial<Record<Step["action"], string>> = {
  "Trim whitespace": "Removes spaces before and after the text in every cell.",
  "Remove exact duplicates":
    "Removes rows that repeat another row exactly and keeps the first. Check first: two identical rows can be two real measurements.",
  "Drop blank rows":
    "Removes rows where this column is empty. Zeros and text codes stay.",
  "Fill blanks":
    "Writes the same value into every empty cell of this column. Only use it when you know the value.",
  "Mark missing":
    "Empties cells that hold a code such as −999 or NA. The rest of each row stays as it is.",
  "Convert units":
    "Converts every reading to the other unit, then removes the old column.",
  "Replace value": "Changes one value to another wherever it fills the cell.",
  "Rename column": "Changes the column’s name. The values stay the same.",
  "Remove column": "Removes this column from every row.",
  "Calculate column":
    "Adds a column worked out from others. Put column names in square brackets, such as [Mass (g)] / [Volume (mL)].",
  "Keep rows where":
    "Keeps the rows that pass a comparison, such as >= 5 or != West. Rows where the cell is empty are removed.",
  "Filter equals": "Keeps only the rows that match this value.",
  "Keep first per key": "Keeps the first row for each value in this column.",
  "Keep last per key": "Keeps the last row for each value in this column.",
};
const prompts: Partial<Record<Step["action"], string>> = {
  "Mark missing": "Code for no result",
  "Fill blanks": "Value",
  "Filter equals": "Value",
  "Replace value": "Value to change",
  "Rename column": "New name",
  "Calculate column": "Formula",
  "Keep rows where": "Comparison",
};

// One cleaning step, chosen by hand.
export function StepEditor({
  rows,
  step,
  save,
  apply,
}: {
  rows: Row[];
  step: Step;
  save: (s: Step | null) => void;
  apply: (s: Step, rows: Row[]) => void;
}) {
  const fields = dataFields(rows),
    title = useRef<HTMLHeadingElement>(null),
    [change] = previewSteps(rows, [step]);
  useEffect(() => title.current?.focus(), []);
  return (
    <>
      <h3 ref={title} tabIndex={-1}>
        Check this change
      </h3>
      <Select
        label="Cleaning step"
        value={step.action}
        list={cleaning}
        onChange={(v) => save({ ...step, action: v as Step["action"] })}
      />
      {meaning[step.action] && <p>{meaning[step.action]}</p>}
      {step.action === "Calculate column" ? (
        <label>
          New column’s name
          <input
            value={step.column}
            onChange={(e) => save({ ...step, column: e.target.value })}
          />
        </label>
      ) : (
        !globalOps.includes(step.action) && (
          <Select
            label="Which column?"
            value={step.column}
            list={fields}
            empty="Choose a column"
            onChange={(column) => save({ ...step, column })}
          />
        )
      )}
      {step.action === "Convert units" && (
        <Select
          label="Convert into"
          value={step.value}
          list={fields.filter((f) => f !== step.column)}
          empty="Choose a column"
          onChange={(value) => save({ ...step, value })}
        />
      )}
      {prompts[step.action] && (
        <label>
          {prompts[step.action]}
          <input
            value={step.value}
            onChange={(e) => save({ ...step, value: e.target.value })}
          />
        </label>
      )}
      {step.action === "Replace value" && (
        <label>
          Change it to
          <input
            value={step.to ?? ""}
            onChange={(e) => save({ ...step, to: e.target.value })}
          />
        </label>
      )}
      {change.error ? (
        <p>{change.error}</p>
      ) : (
        <>
          <h3>
            {change.removed
              ? change.removed + " rows will be removed"
              : step.action.startsWith("Sort")
                ? "The order will change"
                : change.changed + " rows will change"}
          </h3>
          <small>
            {rows.length} rows now, {change.rows.length} after. You can undo
            this in History.
          </small>
          {change.example && <p>For example: {change.example}</p>}
          {step.action.startsWith("Sort") && (
            <p>
              First values:{" "}
              {change.rows
                .slice(0, 4)
                .map((r) => r[step.column])
                .join(", ")}
            </p>
          )}
          <button
            className="primary full"
            onClick={() => apply(step, change.rows)}
          >
            Apply this change
          </button>
        </>
      )}
      <button className="full" onClick={() => save(null)}>
        Cancel
      </button>
    </>
  );
}
