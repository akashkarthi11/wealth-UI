import { pdfTable } from "./pdfTable";
import type { Piece } from "./pdfTable";
import { parseCsv } from "./vda";

// Turns a CSV, Excel or PDF file into tables, in the visitor's browser. The file is never sent anywhere.
const PDFJS = "/pdfjs-6.5.438";
const MAX_PAGES = 300;
const MAX_UNPACKED = 80 * 1024 * 1024;

export class FileProblem extends Error {
  // password: the file opens only with one.
  constructor(
    message: string,
    readonly password = false,
  ) {
    super(message);
  }
}

export async function readTablesOf(file: File, password: string): Promise<string[][][]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const start = String.fromCharCode(...bytes.subarray(0, 1024));
  if (start.startsWith("PK")) return readExcel(bytes);
  if (start.includes("%PDF-")) return [pdfTable(await readPdf(bytes, password))];
  if (start.startsWith("\xD0\xCF\x11\xE0")) throw new FileProblem("This is an old Excel file (.xls) or an Excel file with a password. Open it in Excel, save it as .xlsx without a password, and choose that file.");
  const text = new TextDecoder(start.startsWith("\xFF\xFE") ? "utf-16le" : "utf-8").decode(bytes);
  // Some sites give a web page with the ending .xls.
  if (/<table[\s>]/i.test(text)) return [...new DOMParser().parseFromString(text, "text/html").querySelectorAll("table")].map((t) => [...t.rows].map((r) => [...r.cells].map((c) => (c.textContent ?? "").trim())));
  return [parseCsv(text)];
}

// ---- Excel (.xlsx): a zip file with XML inside
async function unzip(bytes: Uint8Array): Promise<(name: string) => Promise<string | null>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 70_000 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw new FileProblem("The Excel file is not complete. Download it again.");
  const files = new Map<string, { at: number; size: number; packed: boolean }>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = view.getUint16(at + 28, true);
    files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/^\//, ""), { at: view.getUint32(at + 42, true), size: view.getUint32(at + 20, true), packed: view.getUint16(at + 10, true) !== 0 });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  let unpacked = 0;
  return async (name) => {
    const entry = files.get(name);
    if (!entry) return null;
    const from = entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true);
    const data = bytes.slice(from, from + entry.size);
    if (!entry.packed) return new TextDecoder().decode(data);
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      unpacked += value.length;
      if (unpacked > MAX_UNPACKED) throw new FileProblem("The Excel file is too large. Split it into smaller files.");
      text += decoder.decode(value, { stream: true });
    }
  };
}

const child = (node: Element, tag: string) => [...node.children].filter((c) => c.localName === tag);
const all = (node: Document | Element, tag: string) => [...node.getElementsByTagNameNS("*", tag)];

async function readExcel(bytes: Uint8Array): Promise<string[][][]> {
  if (typeof DecompressionStream === "undefined") throw new FileProblem("This browser is too old to read Excel files. Update it, or save the file as CSV.");
  const open = await unzip(bytes);
  const xml = async (name: string) => {
    const text = await open(name);
    return text === null ? null : new DOMParser().parseFromString(text, "application/xml");
  };
  const book = await xml("xl/workbook.xml");
  if (!book) throw new FileProblem("This is a zip file, not an Excel file. Open it and choose the file inside.");
  const links = new Map(all((await xml("xl/_rels/workbook.xml.rels")) ?? book, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
  // Text without the reading help (rPh) that some languages add.
  const words = (node: Element) => all(node, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent).join("");
  const shared = all((await xml("xl/sharedStrings.xml")) ?? new Document(), "si").map(words);
  const styles = await xml("xl/styles.xml");
  const formats = new Map(styles ? all(styles, "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""]) : []);
  const isDate = (styles ? all(styles, "cellXfs") : []).flatMap((x) =>
    all(x, "xf").map((f) => {
      const id = Number(f.getAttribute("numFmtId"));
      const code = formats.get(id);
      return code === undefined ? (id >= 14 && id <= 22) || (id >= 45 && id <= 47) : /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
    }),
  );
  const days = /^(1|true)$/.test(all(book, "workbookPr")[0]?.getAttribute("date1904") ?? "") ? 24_107 : 25_569;
  const value = (cell: Element) => {
    const type = cell.getAttribute("t");
    if (type === "inlineStr") return words(cell);
    const text = child(cell, "v")[0]?.textContent ?? "";
    if (type === "s") return shared[Number(text)] ?? "";
    if (type || !text || !isDate[Number(cell.getAttribute("s") ?? 0)]) return text;
    return new Date(Math.round((Number(text) - days) * 86_400) * 1000).toISOString().slice(0, 19).replace("T", " ");
  };
  const tables: string[][][] = [];
  for (const sheet of all(book, "sheet")) {
    const id = [...sheet.attributes].find((a) => a.localName === "id" && a.namespaceURI)?.value ?? "";
    const target = links.get(id) ?? "";
    const page = await xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (!page) continue;
    const rows = all(page, "row").map((row) => {
      const cells: string[] = [];
      for (const cell of child(row, "c")) {
        const letters = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
        const at = letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : cells.length;
        while (cells.length < at && at < 500) cells.push("");
        cells[Math.min(at, 500)] = value(cell).trim();
      }
      return cells;
    });
    tables.push(rows.filter((row) => row.some(Boolean)));
  }
  return tables;
}

// ---- PDF: Mozilla's PDF.js, loaded only when a PDF is chosen
interface PdfText {
  str?: string;
  width: number;
  transform: number[];
}

async function readPdf(bytes: Uint8Array, password: string): Promise<Piece[][]> {
  const pdfjs = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${location.origin}${PDFJS}/pdf.min.mjs`).catch(() => {
    throw new FileProblem("The PDF reader did not load. Check the connection, or update your browser.");
  });
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({ data: bytes, password: password || undefined });
  try {
    const pdf = await task.promise.catch((e: Error) => {
      if (e.name === "PasswordException") throw new FileProblem(password ? "That password did not open the PDF. Try again." : "This PDF has a password. Type it here; it stays on your device.", true);
      throw new FileProblem("This PDF could not be opened. Download it again.");
    });
    if (pdf.numPages > MAX_PAGES) throw new FileProblem(`The PDF has more than ${MAX_PAGES} pages. Choose a shorter period.`);
    const pages: Piece[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const [a, b, c, d, e, f] = page.getViewport({ scale: 1 }).transform as number[];
      const { items } = (await page.getTextContent()) as { items: PdfText[] };
      pages.push(
        items.flatMap((item) => {
          if (!item.str?.trim()) return [];
          const [p, q, r, s, x, y] = item.transform;
          const left = a * x + c * y + e;
          return [{ x: left, right: left + item.width, y: b * x + d * y + f, size: Math.hypot(r, s) || Math.hypot(p, q) || 8, text: item.str }];
        }),
      );
      page.cleanup();
    }
    if (!pages.some((page) => page.length)) throw new FileProblem("This PDF is only a picture, so its text cannot be read. Download the report as Excel or CSV.");
    return pages;
  } finally {
    task.destroy();
  }
}
