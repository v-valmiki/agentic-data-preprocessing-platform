import {
  cleaning,
  columns,
  dataFields,
  globalOps,
  localPlan,
  type Row,
  type Step,
} from "../lab";

// The planner used when no AI model is connected. It understands a limited set
// of requests, but drives the same tools, approvals and trace as the model.
type Call = { name: string; args: Record<string, unknown> };
type Result = Record<string, unknown> & { note?: string; error?: string };
type Found = { title: string; suggested_step?: Step };

const bare = (c: string) =>
  c
    .replace(/\s*[([][^)\]]*[)\]]\s*$/, "")
    .trim()
    .toLowerCase();
// Columns named in a request, in order. The unit can be left out.
export function mentioned(text: string, fields: string[]) {
  const t = text.toLowerCase();
  // Whole words only, or "average" would match a column called Age.
  const find = (name: string) =>
    t.match(
      new RegExp(
        "(?<![a-z0-9])" +
          name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
          "(?![a-z0-9])",
      ),
    )?.index ?? -1;
  const hits = fields.flatMap((f) => {
    for (const name of [f.toLowerCase(), bare(f)]) {
      const at = name.length > 1 ? find(name) : -1;
      if (at >= 0) return [{ f, at, size: name.length }];
    }
    return [];
  });
  // Two columns can share a name and differ only in unit. Keep one of them.
  return hits
    .filter(
      (h, i) =>
        !hits.some(
          (o, j) =>
            o.at === h.at && (o.size > h.size || (o.size === h.size && j < i)),
        ),
    )
    .sort((a, b) => a.at - b.at)
    .map((h) => h.f);
}
const help =
  "I’m running on built-in rules, so I only understand some requests. Try “clean this up”, “compare A1C by site”, “chart A1C against glucose”, “predict A1C from glucose” or “remove repeated rows”, using your own column names.";

function* script(text: string, rows: Row[]): Generator<Call, string, Result> {
  const fields = dataFields(rows),
    profile = columns(rows).filter((c) => fields.includes(c.name)),
    numbers = profile.filter((c) => c.numeric).map((c) => c.name),
    usual =
      profile.find(
        (c) =>
          !c.numeric &&
          !c.date &&
          c.unique >= 2 &&
          c.unique <= 12 &&
          !/\bid$/i.test(c.name),
      )?.name ?? "";
  const said: string[] = [],
    t = text.toLowerCase();
  const specific =
    /duplicat|repeat|whitespace|spaces|convert|rename|sort (?!out)|fill|\bmark\b|\btreat\b/.test(
      t,
    );
  const tidy =
    !specific && /\b(clean|tidy|fix|prepare|get .*ready|sort out)\b/.test(t);
  const inspect =
    !specific &&
    /\b(wrong|problems?|issues?|errors?|quality|messy|check|look over|review)\b/.test(
      t,
    );
  let did = false;

  if (tidy || inspect) {
    did = true;
    yield { name: "look_at_table", args: {} };
    const found = yield { name: "find_problems", args: {} };
    const list = (found.problems ?? []) as Found[],
      fixes = list.flatMap((p) => p.suggested_step ?? []);
    if (!list.length)
      said.push("I checked the table and found nothing to fix.");
    else if (!tidy)
      said.push(
        `I found ${list.length} things to look at. ${fixes.length ? `${fixes.length} have a suggested fix. Say “clean this up” and I’ll line them up for you.` : "They all need your judgment."}`,
      );
    else if (!fixes.length)
      said.push(
        "What’s left needs your judgment, so I haven’t changed anything.",
      );
    else {
      const answer = yield {
        name: "propose_changes",
        args: {
          reason:
            "These are the problems I can repair safely. The order matters, because one can hide another.",
          steps: fixes,
        },
      };
      if (!answer.approved) {
        if (answer.feedback)
          return yield* script(String(answer.feedback), rows);
        return "Nothing was changed. Tell me what to do differently, or approve only the fixes you want.";
      }
      const again = yield { name: "find_problems", args: {} };
      const left = (again.problems ?? []) as Found[],
        open = left.filter((p) => !p.suggested_step),
        more = left.length - open.length;
      said.push(
        `I applied ${answer.applied} ${answer.applied === 1 ? "change" : "changes"} and checked again. The table now has ${answer.rows_now} rows.`,
      );
      if (more)
        said.push(
          `${more} suggested ${more === 1 ? "fix is" : "fixes are"} still open.`,
        );
      if (open.length)
        said.push(
          "Worth knowing: " + open.map((p) => p.title).join("; ") + ".",
        );
    }
  }

  const parts = text
    .split(/\s*(?:[;\n]|,|\.\s+|\bthen\b)\s*/i)
    .flatMap((p) =>
      p.split(
        /(?:^|\s+)and\s+(?=(?:show|chart|plot|compare|predict|remove|drop|convert|trim|sort|fill|estimate|simulate|test|mark|treat|draw)\b)/i,
      ),
    )
    .filter((p) => p.trim());
  const changes: Step[] = [],
    analysis: string[] = [];
  for (const p of parts) {
    const l = p.toLowerCase(),
      step = localPlan(p, fields),
      named = mentioned(p, fields),
      rename = p.match(/\brename\b.+?\bto\s+["“]?(.+?)["”]?\s*$/i),
      keep = p.match(/(>=|<=|!=|=|>|<)\s*["“]?([^"”]+?)["”]?\s*$/);
    if (rename && named[0])
      changes.push({
        action: "Rename column",
        column: named[0],
        value: rename[1],
      });
    else if (/\b(keep|filter)\b/.test(l) && keep && named[0])
      changes.push({
        action: "Keep rows where",
        column: named[0],
        value: keep[1] + " " + keep[2],
      });
    else if (/\b(remove|drop|delete)\b.*\bcolumn\b/.test(l) && named[0])
      changes.push({ action: "Remove column", column: named[0], value: "" });
    else if (/repeat/.test(l) && /remove|drop|delete/.test(l))
      changes.push({
        action: "Remove exact duplicates",
        column: "",
        value: "",
      });
    else if (step && cleaning.includes(step.action)) {
      if (tidy) continue;
      const whole = globalOps.includes(step.action);
      changes.push({
        action: step.action,
        column: whole ? "" : (named[0] ?? ""),
        value: step.action === "Convert units" ? (named[1] ?? "") : step.value,
      });
    } else if (
      /\b(chart|plot|graph|draw|trend|correlat|relationship|against|versus|vs|compare|average|mean|summar|predict|model|regress|estimate|simulat|distribution|spread)/.test(
        l,
      )
    )
      analysis.push(p);
  }
  if (changes.length) {
    did = true;
    const steps: Step[] = [];
    for (const c of changes) {
      let column = c.column;
      if (!column && !globalOps.includes(c.action)) {
        const a = yield {
          name: "ask_user",
          args: {
            question: `Which column should I use for “${c.action.toLowerCase()}”?`,
            options: fields.slice(0, 5),
          },
        };
        column = mentioned(String(a.answer ?? ""), fields)[0] ?? "";
      }
      steps.push({ ...c, column });
    }
    const answer = yield {
      name: "propose_changes",
      args: { reason: "This is what you asked for.", steps },
    };
    if (!answer.approved) {
      if (answer.feedback) return yield* script(String(answer.feedback), rows);
      return "Nothing was changed.";
    }
    said.push(
      `Done. The table now has ${answer.rows_now} rows, and the earlier version is in History.`,
    );
  }
  for (const p of analysis) {
    did = true;
    const l = p.toLowerCase(),
      named = mentioned(p, fields),
      values = named.filter((n) => numbers.includes(n)),
      group = named.find((n) => !numbers.includes(n)) || usual,
      by = group ? { group } : {};
    let y: string | undefined = values[0];
    if (!y && numbers.length > 1 && !/trend|relationship|chart|plot/.test(l)) {
      const a = yield {
        name: "ask_user",
        args: {
          question: "Which measurement do you mean?",
          options: numbers.slice(0, 5),
        },
      };
      y = mentioned(String(a.answer ?? ""), numbers)[0];
    }
    y ??= numbers.at(-1);
    if (!y) {
      said.push("I couldn’t find a column of numbers to use.");
      continue;
    }
    let x = values[1] ?? numbers.findLast((n) => n !== y) ?? "";
    // "Can glucose predict A1C" names the input first. "From" reverses it.
    if (values[1] && /\w.*\bpredicts?\b/.test(l) && !/\b(from|using)\b/.test(l))
      if (l.search(/\bpredicts?\b/) > l.indexOf(bare(values[0])))
        [x, y] = [y, x];
    let r: Result;
    if (/predict|model|regress/.test(l))
      r = yield { name: "test_prediction", args: { x, y, ...by } };
    else if (/estimate|simulat/.test(l))
      r = yield { name: "estimate_average", args: { measure: y } };
    else if (/distribution|spread/.test(l))
      r = yield { name: "draw_chart", args: { kind: "distribution", y } };
    else if (/compare|average|mean|summar/.test(l) && values.length < 2) {
      r = yield { name: "summarize", args: { measure: y, ...by } };
      if (!r.error && group)
        yield {
          name: "draw_chart",
          args: { kind: "average_by_group", y, group },
        };
    } else
      r = yield { name: "draw_chart", args: { kind: "scatter", x, y, ...by } };
    said.push(
      r.error
        ? `That didn’t work: ${r.error}`
        : r.shown
          ? `Here’s ${r.note}.`
          : `${r.note}.`,
    );
  }
  return did ? said.join(" ") : help;
}

// Replays the script against the results so far, then returns the next move.
export function decide(text: string, results: Result[], rows: Row[]) {
  const run = script(text, rows);
  let move = run.next();
  for (const r of results) {
    if (move.done) break;
    move = run.next(r);
  }
  return move.done
    ? { text: move.value as string, call: undefined }
    : { call: move.value as Call, text: "" };
}
