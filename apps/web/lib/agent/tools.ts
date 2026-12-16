import { z } from "zod";
import { cleaning } from "../lab";

// The server shows these to the model. The browser runs them.
const column = z.string().max(150).describe("Exact column name");
export const tools = {
  look_at_table: {
    label: "Read the table",
    description:
      "Get every column with its type, empty cells, range and a few example values.",
    schema: z.object({}),
  },
  find_problems: {
    label: "Looked for problems",
    description:
      "Scan for stray spaces, missing-value codes, mixed units, spelling variants, repeated rows, empty cells and outliers. Returns suggested fix steps in a safe order.",
    schema: z.object({}),
  },
  get_rows: {
    label: "Read some rows",
    description:
      "Read up to 8 rows, optionally only those where a column matches a comparison such as >= 5 or = West.",
    schema: z.object({
      column: column.optional(),
      comparison: z.string().max(100).optional(),
    }),
  },
  summarize: {
    label: "Worked out the numbers",
    description:
      "Count, average, median, lowest and highest of a number column, optionally for each group.",
    schema: z.object({ measure: column, group: column.optional() }),
  },
  draw_chart: {
    label: "Drew a chart",
    description:
      "Show a chart to the user and get a description of the pattern. y must be a number column. x is needed for scatter and line.",
    schema: z.object({
      kind: z.enum(["scatter", "line", "average_by_group", "distribution"]),
      y: column,
      x: column.optional(),
      group: column.optional(),
    }),
  },
  test_prediction: {
    label: "Tested a prediction",
    description:
      "Fit a model that predicts y from x, then test it on groups it never saw. Compare the error with simple guessing.",
    schema: z.object({
      x: column,
      y: column,
      group: column.optional().describe("Keeps related rows together"),
      method: z.enum(["Linear regression", "Random forest"]).optional(),
    }),
  },
  estimate_average: {
    label: "Estimated an average",
    description:
      "Estimate the range an average could plausibly fall in, using 1,000 bootstrap draws.",
    schema: z.object({ measure: column, group: column.optional() }),
  },
  propose_changes: {
    label: "Suggested changes",
    description:
      "Propose an ordered list of changes to the table. The user reviews and approves them. This is the only way to change data. " +
      "Values: Mark missing = the code; Convert units = exact target column; Replace value = old value, with the new one in to; Rename column = new name; " +
      "Calculate column = column is the new name and value is arithmetic such as [Mass (g)] / [Volume (mL)]; Keep rows where = comparison such as >= 5; Fill blanks = replacement. " +
      "Put column names in square brackets inside formulas. Leave out anything unused.",
    schema: z.object({
      reason: z.string().max(400).describe("One plain sentence"),
      steps: z
        .array(
          z.object({
            action: z.enum(cleaning as unknown as [string, ...string[]]),
            column: z.string().max(150).nullish(),
            value: z.string().max(300).nullish(),
            to: z.string().max(200).nullish(),
          }),
        )
        .min(1)
        .max(20),
    }),
  },
  ask_user: {
    label: "Asked you a question",
    description:
      "Ask one short question when the request is ambiguous or the answer needs lab knowledge. Offer 2 to 4 options.",
    schema: z.object({
      question: z.string().max(300),
      options: z.array(z.string().max(120)).max(5),
    }),
  },
} as const;
export type ToolName = keyof typeof tools;
// These wait for a person before the graph continues.
export const needsPerson = (name: string) =>
  name === "propose_changes" || name === "ask_user";

export const wire = z.object({
  session: z.string().regex(/^[\w-]{8,64}$/),
  columns: z
    .array(z.object({ name: z.string().max(150), type: z.string().max(20) }))
    .max(130),
  rows: z.number().int().min(0).max(30000),
  messages: z
    .array(
      z.discriminatedUnion("role", [
        z.object({ role: z.literal("user"), text: z.string().max(2000) }),
        z.object({
          role: z.literal("assistant"),
          text: z.string().max(8000),
          calls: z
            .array(
              z.object({
                id: z.string().max(100),
                name: z.string().max(60),
                args: z.record(z.string(), z.unknown()),
              }),
            )
            .max(12),
        }),
        z.object({
          role: z.literal("tool"),
          id: z.string().max(100),
          name: z.string().max(60),
          text: z.string().max(9000),
        }),
      ]),
    )
    .min(1)
    .max(60),
  trace: z
    .object({
      traceId: z.string().regex(/^[0-9a-f]{32}$/),
      spanId: z.string().regex(/^[0-9a-f]{16}$/),
    })
    .optional(),
  // Tool calls finished in the browser since the last request.
  spans: z
    .array(
      z.object({
        name: z.string().max(60),
        start: z.number(),
        end: z.number(),
        ok: z.boolean(),
      }),
    )
    .max(20),
});
export type Wire = z.infer<typeof wire>;
export type Status = {
  ready: boolean;
  access: "open" | "account" | "off";
  model: string;
  tracing: boolean;
  // Traces also hold messages and tool results.
  content?: boolean;
};
