import Papa from "papaparse";
import { seal, unseal, type Account } from "./accounts";
import { source, keys, type Row, type Book, type Source } from "./lab";
function objects(name: string, rows: Row[]) {
  if (
    !Array.isArray(rows) ||
    !rows.every((r) => r && typeof r === "object" && !Array.isArray(r))
  )
    throw Error("Provide an array of flat records.");
  const h = keys(rows);
  return source(name, [
    h,
    ...rows.map((r) => h.map((k) => (Object.hasOwn(r, k) ? r[k] : null))),
  ]);
}
export async function readFile(file: File, skip = 0): Promise<Source[]> {
  const name = file.name,
    ext = name.split(".").pop()?.toLowerCase();
  const bytes = await file.arrayBuffer();
  if (ext === "xlsx") {
    const { unzipSync } = await import("fflate");
    let total = 0;
    unzipSync(new Uint8Array(bytes), {
      filter: (f) => {
        total += f.originalSize;
        if (total > 40000000) throw Error("Expanded workbook exceeds 40 MB.");
        return false;
      },
    });
    const { Workbook } = await import("exceljs");
    const wb = new Workbook();
    await wb.xlsx.load(bytes);
    return wb.worksheets
      .filter((s) => s.state === "visible" && s.rowCount)
      .map((s) => {
        if (
          s.rowCount > 30001 ||
          s.columnCount > 120 ||
          s.columnCount * s.rowCount > 500000
        )
          throw Error("Workbook sheet is too large.");
        const grid: unknown[][] = [];
        s.eachRow((row) => {
          const values: unknown[] = [];
          row.eachCell((c, i) => {
            if (c.formula && c.result === undefined)
              throw Error("Export formulas with calculated results first.");
            values[i - 1] = c.formula ? c.result : c.value;
          });
          grid.push(values);
        });
        return source(name + " · " + s.name, grid.slice(skip));
      });
  }
  if (ext === "parquet") {
    const { parquetMetadata, parquetReadObjects } = await import("hyparquet");
    const meta = parquetMetadata(bytes);
    if (
      Number(meta.num_rows) > 30000 ||
      meta.row_groups.reduce((s, g) => s + Number(g.total_byte_size), 0) >
        40000000
    )
      throw Error("Expanded Parquet exceeds local limits.");
    return [objects(name, await parquetReadObjects({ file: bytes }))];
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (ext === "json") return [objects(name, JSON.parse(text))];
  if (ext === "jsonl" || ext === "ndjson")
    return [
      objects(
        name,
        text
          .split(/\r?\n/)
          .filter((l) => l.trim())
          .map((l) => JSON.parse(l)),
      ),
    ];
  if (!["csv", "tsv", "txt"].includes(ext ?? ""))
    throw Error("Unsupported format. Export a delimited table first.");
  const table = skip ? text.split(/\r?\n/).slice(skip).join("\n") : text;
  const result = Papa.parse<string[]>(table, {
    delimiter: ext === "tsv" ? "\t" : "",
    delimitersToGuess: [",", "\t", ";", "|"],
    skipEmptyLines: true,
  });
  if (result.errors.some((e) => e.code !== "UndetectableDelimiter"))
    throw Error(result.errors[0].message);
  return [source(name, result.data)];
}
export function save(
  name: string,
  data: BlobPart,
  type = "application/octet-stream",
) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export async function exportBook(book: Book, format: string) {
  const rows = book.versions.at(-1)!.rows,
    h = keys(rows),
    name = book.title + "-v" + book.versions.length + ".";
  if (format === "csv" || format === "tsv")
    return save(
      name + format,
      Papa.unparse(
        { fields: h, data: rows.map((r) => h.map((c) => r[c] ?? "")) },
        {
          delimiter: format === "csv" ? "," : "\t",
          escapeFormulae: /^(?:[=+@\t\r]|-(?!\d|\.\d))/,
        },
      ),
      "text/plain;charset=utf-8",
    );
  if (format === "xlsx") {
    const { Workbook } = await import("exceljs");
    const wb = new Workbook(),
      sheet = wb.addWorksheet("Measurements");
    sheet.addRow(h);
    sheet.addRows(rows.map((r) => h.map((c) => r[c] ?? "")));
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    return save(name + format, (await wb.xlsx.writeBuffer()) as ArrayBuffer);
  }
  if (format === "parquet") {
    const { parquetWriteBuffer } = await import("hyparquet-writer");
    return save(
      name + format,
      parquetWriteBuffer({
        columnData: h.map((c) => ({
          name: c,
          type: "STRING",
          data: rows.map((r) => r[c] ?? null),
        })),
      }),
    );
  }
  return save(
    name + format,
    JSON.stringify(format === "json" ? rows : book, null, 2),
    "application/json",
  );
}
const databases = new Map<string, Promise<IDBDatabase>>();
function database(account?: Account) {
  const name = account?.key ? "numa-books-" + account.id : "numa-lab";
  if (!databases.has(name))
    databases.set(
      name,
      new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () =>
          req.result.createObjectStore("books", { keyPath: "id" });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
    );
  return databases.get(name)!;
}
export async function recent(account?: Account): Promise<Book[]> {
  await writes;
  const d = await database(account);
  const rows = await new Promise<Book[]>((resolve, reject) => {
    const req = d.transaction("books").objectStore("books").getAll();
    req.onsuccess = async () => {
      try {
        const key = account?.key;
        resolve(
          key
            ? await Promise.all(req.result.map((row) => unseal(row, key)))
            : req.result,
        );
      } catch (e) {
        reject(e);
      }
    };
    req.onerror = () => reject(req.error);
  });
  return rows.sort((a, b) => b.updated - a.updated);
}
let writes = Promise.resolve();
export function persist(book: Book, remove = false, account?: Account) {
  const task = writes.then(() => saveBook(book, remove, account));
  writes = task.catch(() => {});
  return task;
}
export function saved() {
  return writes;
}
async function saveBook(book: Book, remove: boolean, account?: Account) {
  if (account && account.expires <= Date.now()) throw Error("Session expired");
  const data =
    !remove && account?.key ? await seal(book.id, book, account.key) : book;
  const d = await database(account);
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction("books", "readwrite"),
      store = tx.objectStore("books");
    if (remove) store.delete(book.id);
    else store.put(data);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
