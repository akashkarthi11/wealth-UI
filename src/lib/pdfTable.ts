import { columnsOf, parseDate } from "./vda";

// Text of a PDF page: where each piece stands. y grows downwards.
export interface Piece {
  x: number;
  right: number;
  y: number;
  size: number;
  text: string;
}
type Line = Piece[];

// A PDF holds only pieces of text and their places. This puts them back into rows and columns, using the row of headings.
export function pdfTable(pages: Piece[][]): string[][] {
  const out: string[][] = [];
  let edges: number[] | null = null;
  const sheets = pages.map((page) => {
    const lines = toLines(page);
    return { lines, head: findHead(lines) };
  });
  // No known headings at all: take the row above the first date, and the visitor names the columns.
  if (!sheets.some((sheet) => sheet.head)) for (const sheet of sheets) if ((sheet.head = guessHead(sheet.lines))) break;
  for (const { lines, head } of sheets) {
    let body = lines;
    if (head) {
      body = lines.slice(head.to);
      edges = edgesOf(head.cells, body);
      if (!out.length) out.push(head.cells.map((c) => c.text));
    }
    if (edges) out.push(...rowsOf(body, edges));
  }
  return out;
}

function toLines(page: Piece[]): Line[] {
  const lines: Line[] = [];
  for (const piece of [...page].filter((p) => p.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0].y - piece.y) < Math.min(line[0].size, piece.size) * 0.45) line.push(piece);
    else lines.push([piece]);
  }
  // Pieces close to each other are one cell.
  return lines.map((line) => {
    const cells: Line = [];
    for (const p of line.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? p.x - last.right : Infinity;
      if (last && gap < p.size * 0.6) {
        last.text += (gap > p.size * 0.12 && !last.text.endsWith(" ") ? " " : "") + p.text;
        last.right = Math.max(last.right, p.right);
      } else cells.push({ ...p });
    }
    return cells.map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() }));
  });
}

function guessHead(lines: Line[]): { to: number; cells: Line } | null {
  const first = lines.findIndex((line) => line.length > 3 && line.some((c) => parseDate(c.text)));
  for (let at = first - 1; at >= Math.max(0, first - 4); at--) if (lines[at].length > 3) return { to: at + 1, cells: lines[at] };
  return null;
}

// Headings may stand on up to four lines: "Total" above "amount (INR)".
function findHead(lines: Line[]): { to: number; cells: Line } | null {
  let best: { to: number; cells: Line; score: number } | null = null;
  const firstDate = lines.findIndex((line) => line.length > 2 && line.some((c) => parseDate(c.text)));
  const until = firstDate < 0 ? Math.min(lines.length, 60) : firstDate;
  for (let from = 0; from < until; from++) {
    const cells: Line = [];
    for (let to = from; to < Math.min(from + 4, until); to++) {
      if (to > from && lines[to][0].y - lines[to - 1][0].y > lines[to][0].size * 2.2) break;
      for (const p of lines[to]) {
        const over = cells.find((c) => Math.min(c.right, p.right) - Math.max(c.x, p.x) > 0);
        if (over) {
          over.text += ` ${p.text}`;
          over.x = Math.min(over.x, p.x);
          over.right = Math.max(over.right, p.right);
        } else cells.push({ ...p });
      }
      cells.sort((a, b) => a.x - b.x);
      const names = cells.map((c) => c.text);
      const known = Object.keys(columnsOf(names)).length;
      if (cells.length < 4 || known < 3 || names.some((n) => n.length > 60)) continue;
      // More known words, then more columns, then fewer lines.
      const score = known * 100 + cells.length * 10 - (to - from);
      if (!best || score > best.score) best = { to: to + 1, cells: cells.map((c) => ({ ...c })), score };
    }
  }
  return best;
}

// The border between two columns: the widest place between their headings that the fewest cells cross.
function edgesOf(head: Line, body: Line[]): number[] {
  const cells = body.filter((line) => line.length > 2).flat();
  return head.slice(1).map((next, i) => {
    const from = (head[i].x + head[i].right) / 2;
    const to = (next.x + next.right) / 2;
    const steps = 80;
    const crossed = Array.from({ length: steps + 1 }, (_, n) => {
      const x = from + ((to - from) * n) / steps;
      return [...cells, head[i], next].filter((c) => c.x < x && c.right > x).length;
    });
    const least = Math.min(...crossed);
    let start = 0;
    let run = [0, 0];
    crossed.forEach((n, at) => {
      if (n !== least) start = at + 1;
      else if (at - start >= run[1] - run[0]) run = [start, at];
    });
    return from + ((to - from) * (run[0] + run[1])) / 2 / steps;
  });
}

function rowsOf(lines: Line[], edges: number[]): string[][] {
  const cut = lines
    .filter((line) => !/^(sub ?|grand )?total\b|^page\b|generated|^\d+ (of|\/) \d+$/i.test(line.map((c) => c.text).join(" ")))
    .map((line) => {
      const cells = Array<string>(edges.length + 1).fill("");
      for (const c of line) {
        const at = edges.filter((x) => (c.x + c.right) / 2 > x).length;
        cells[at] = cells[at] ? `${cells[at]} ${c.text}` : c.text;
      }
      return { y: line[0].y, size: line[0].size, cells, dated: cells.some((t) => parseDate(t)) };
    });
  // A date can be broken over two or three lines: "13 May", then "2025".
  cut.forEach((line, at) => {
    line.dated ||= line.cells.some((text, column) => {
      if (!/^\d{1,4}[-/.\s]\s*\w*[-/.,\s]*\w*[-/.,]?$/.test(text)) return false;
      const next = cut.slice(at + 1, at + 4).filter((l) => l.y - line.y < line.size * 3 && l.cells[column]);
      return next.some((_, n) => parseDate(joined([text, ...next.slice(0, n + 1).map((l) => l.cells[column])])));
    });
  });
  // Every row has one line with its date. Between two dates, the rows part at the widest gap; the last one when gaps are equal.
  const dates = cut.flatMap((line, at) => (line.dated ? [at] : []));
  const gap = (at: number) => cut[at].y - cut[at - 1].y;
  const starts = dates.map((to, n) => {
    if (!n) return 0;
    let start = to;
    for (let at = to - 1; at > dates[n - 1]; at--) if (gap(at) > gap(start) + 0.5) start = at;
    return start;
  });
  // Text further away than a line of the same cell can be, such as a note under the table, is no part of the row.
  const apart = Math.min(...dates.slice(1).map((at, n) => cut[at].y - cut[dates[n]].y), Infinity);
  const near = (at: number) => gap(at) < Math.min(cut[at].size * 1.9, apart * 0.95);
  const used = new Set<number>();
  const rows = dates.map((date, n) => {
    let from = date;
    let to = date + 1;
    while (from > starts[n] && near(from)) from--;
    while (to < (starts[n + 1] ?? cut.length) && near(to)) to++;
    for (let at = from; at < to; at++) used.add(at);
    return edges.concat(0).map((_, column) => joined(cut.slice(from, to).map((line) => line.cells[column])));
  });
  // A line that looks like a trade but has no date is given too, so that it is counted as left out and not lost.
  const lost = cut.filter((line, at) => !used.has(at) && line.cells.filter(Boolean).length > 3 && line.cells.filter((text) => /\d/.test(text)).length > 1);
  return [...rows, ...lost.map((line) => line.cells)];
}

const joined = (parts: string[]) => parts.filter(Boolean).join(" ").replace(/(\d[-/.]) (?=\d)/g, "$1");
