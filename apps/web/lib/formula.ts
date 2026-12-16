// A small arithmetic reader for calculated columns. It never evaluates code.
const functions: Record<string, (n: number) => number> = {
  log10: Math.log10,
  ln: Math.log,
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
};
type Read = (column: string) => number;
export function calculate(text: string, columns: string[]) {
  const tokens: string[] = [];
  const pattern =
    /\s*(\[[^\[\]]+\]|\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+\d*|[-+*/^()])/iy;
  // Accept names written without brackets, longest first so none is cut short.
  const names = [...columns].sort((a, b) => b.length - a.length),
    bare = names.length
      ? new RegExp(
          "\\[[^\\[\\]]+\\]|(?<![A-Za-z0-9_])(?:" +
            names
              .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
              .join("|") +
            ")(?![A-Za-z0-9_])",
          "g",
        )
      : null;
  const source = (
    bare ? text.replace(bare, (m) => (m[0] === "[" ? m : `[${m}]`)) : text
  ).trim();
  if (!source || source.length > 300) throw Error("Enter a formula.");
  while (pattern.lastIndex < source.length) {
    const at = pattern.lastIndex,
      m = pattern.exec(source);
    if (!m)
      throw Error("Can’t read the formula at “" + source.slice(at) + "”.");
    tokens.push(m[1]);
  }
  let i = 0;
  const next = (t: string) => tokens[i] === t && !!++i;
  function sum(): (r: Read) => number {
    let left = product();
    for (;;) {
      const a = left;
      if (next("+")) {
        const b = product();
        left = (r) => a(r) + b(r);
      } else if (next("-")) {
        const b = product();
        left = (r) => a(r) - b(r);
      } else return left;
    }
  }
  function product(): (r: Read) => number {
    let left = signed();
    for (;;) {
      const a = left;
      if (next("*")) {
        const b = signed();
        left = (r) => a(r) * b(r);
      } else if (next("/")) {
        const b = signed();
        left = (r) => a(r) / b(r);
      } else return left;
    }
  }
  function signed(): (r: Read) => number {
    if (next("-")) {
      const a = signed();
      return (r) => -a(r);
    }
    const base = atom();
    if (!next("^")) return base;
    const power = signed();
    return (r) => base(r) ** power(r);
  }
  function atom(): (r: Read) => number {
    const t = tokens[i++];
    if (t === undefined) throw Error("The formula ends too early.");
    if (t === "(") {
      const inner = sum();
      if (!next(")")) throw Error("The formula is missing a bracket.");
      return inner;
    }
    if (t.startsWith("[")) {
      const name = t.slice(1, -1);
      if (!columns.includes(name))
        throw Error("There is no column named “" + name + "”.");
      return (r) => r(name);
    }
    if (/^[\d.]/.test(t)) return () => +t;
    const f = Object.hasOwn(functions, t.toLowerCase())
      ? functions[t.toLowerCase()]
      : null;
    if (!f || !next("("))
      throw Error("Write columns in square brackets, such as [Age] * 2.");
    const inner = sum();
    if (!next(")")) throw Error("The formula is missing a bracket.");
    return (r) => f(inner(r));
  }
  const run = sum();
  if (i < tokens.length)
    throw Error("Can’t read the formula at “" + tokens[i] + "”.");
  return run;
}
