// The VDA (crypto) tax report of the public page. Everything runs in the visitor's browser; no trade is ever sent anywhere.
// Rules used: tax 30% + 4% cess on each sale's profit, only the buying cost is deducted, a loss counts as nil and never reduces another profit, one row for each date bought.
export type Side = "buy" | "sell";
export interface Trade {
  // YYYY-MM-DD, or with a time (YYYY-MM-DDTHH:MM:SS) when the file gives one. India time.
  at: string;
  side: Side;
  coin: string;
  qty: number;
  inr: number;
  tds: number;
  // A file that already names the purchase of each sale: both sides carry the same mark, and are kept together.
  match?: string;
}
export interface VdaRow {
  coin: string;
  qty: number;
  // null: no purchase was entered for this part, so its cost is taken as nil.
  bought: string | null;
  sold: string;
  cost: number;
  received: number;
  income: number;
  loss: number;
}
export interface VdaReport {
  rows: VdaRow[];
  received: number;
  cost: number;
  income: number;
  losses: number;
  tax: number;
  cess: number;
  tds: number;
  balance: number;
  // Coins sold in the year with no purchase to cover them.
  uncovered: string[];
}

export const TAX_PERCENT = 30;
export const CESS_PERCENT = 4;
const NOTHING = 1e-9;

export const dayOf = (at: string) => at.slice(0, 10);
// The financial year "2025-26" of a day.
export function yearOf(day: string): string {
  const y = Number(day.slice(0, 4)) - (day.slice(5, 7) < "04" ? 1 : 0);
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}
// A trade without a time: purchases of a day come before its sales.
const order = (t: Trade) => (t.at.length > 10 ? t.at : `${t.at}T${t.side === "buy" ? "00:00:00" : "23:59:59"}`);

// First bought, first sold, for each coin. Sales of earlier years use up their purchases too.
export function makeReport(trades: Trade[], year: string): VdaReport {
  const lots = new Map<string, { day: string; left: number; each: number }[]>();
  const rows: VdaRow[] = [];
  const uncovered = new Set<string>();
  let tds = 0;
  const sorted = trades.map((t, i) => ({ t, i })).sort((a, b) => (order(a.t) < order(b.t) ? -1 : order(a.t) > order(b.t) ? 1 : a.i - b.i));
  for (const { t } of sorted) {
    const key = t.match ? `${t.coin} ${t.match}` : t.coin;
    const held = lots.get(key) ?? [];
    lots.set(key, held);
    if (t.side === "buy") {
      held.push({ day: dayOf(t.at), left: t.qty, each: t.inr / t.qty });
      continue;
    }
    const mine = yearOf(dayOf(t.at)) === year;
    if (mine) tds += t.tds;
    const total = Math.round(t.inr);
    let left = t.qty;
    let given = 0;
    // The whole-rupee parts of one sale always add up to the sale.
    const part = (take: number) => {
      const upTo = Math.round((total * (t.qty - left + take)) / t.qty);
      const amount = upTo - given;
      given = upTo;
      return amount;
    };
    const add = (take: number, bought: string | null, cost: number) => {
      const received = part(take);
      left -= take;
      if (mine) rows.push({ coin: t.coin, qty: take, bought, sold: dayOf(t.at), cost, received, income: Math.max(0, received - cost), loss: Math.max(0, cost - received) });
    };
    while (left > t.qty * NOTHING && held.length) {
      const lot = held[0];
      const take = Math.min(left, lot.left);
      add(take, lot.day, Math.round(take * lot.each));
      lot.left -= take;
      if (lot.left <= take * NOTHING) held.shift();
    }
    if (left > t.qty * NOTHING) {
      if (mine) uncovered.add(t.coin);
      add(left, null, 0);
    }
  }
  const sum = (pick: (row: VdaRow) => number) => rows.reduce((n, row) => n + pick(row), 0);
  const income = sum((row) => row.income);
  const tax = Math.round((income * TAX_PERCENT) / 100);
  const cess = Math.round((tax * CESS_PERCENT) / 100);
  tds = Math.round(tds);
  return { rows, received: sum((r) => r.received), cost: sum((r) => r.cost), income, losses: sum((r) => r.loss), tax, cess, tds, balance: tax + cess - tds, uncovered: [...uncovered] };
}

// ---- reading a file
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const start = clean.slice(0, 5000);
  const mark = ["\t", ";", ","].reduce((best, c) => (start.split(c).length > start.split(best).length ? c : best), ",");
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === mark) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      out.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell.trim());
  out.push(row);
  return out.filter((r) => r.some(Boolean));
}

export type Field = "date" | "side" | "coin" | "qty" | "total" | "price" | "tds" | "match";
export type Columns = Partial<Record<Field, number>>;
// Each heading is taken by the first word group it fits, so "Price (INR)" is a price and not a total.
const HEADINGS: [Field, RegExp][] = [
  ["match", /^matched row$/i],
  ["tds", /\btds\b/i],
  ["price", /price|\brate\b|per (unit|coin)/i],
  ["qty", /qty|quantity|volume|units|(coin|crypto|token) amount/i],
  ["date", /date|time/i],
  ["side", /side|type|^trade$|buy ?\/ ?sell|action/i],
  ["coin", /market|pair|symbol|coin|crypto|asset|token|currency|\bvda\b/i],
  ["total", /total|\binr\b|value|gross|consideration|amount/i],
];

const BUY = /(?<![a-z])(buy|bought|purchased?)(?![a-z])/i;
const SELL = /(?<![a-z])(sell|sold|sale)(?![a-z])/i;
const NOT_USED = /fee|gst|net\b|\bid\b|p&l|profit|gain|loss/i;

// The headings of a row, by what they hold.
export function columnsOf(row: string[]): Columns {
  const columns: Columns = {};
  row.forEach((name, at) => {
    if (NOT_USED.test(name)) return;
    const hit = HEADINGS.find(([, words]) => words.test(name));
    if (hit && columns[hit[0]] === undefined) columns[hit[0]] = at;
  });
  return columns;
}

export function findColumns(table: string[][]): { header: number; columns: Columns } | null {
  for (let i = 0; i < Math.min(table.length, 40); i++) {
    const columns = columnsOf(table[i]);
    if (columns.date === undefined || columns.qty === undefined) continue;
    // "Order type" can hold Limit or Market: the column that really says buy or sell is the right one.
    const rows = table.slice(i + 1, i + 60);
    const says = (at: number | undefined) => (at === undefined ? 0 : rows.filter((row) => BUY.test(row[at] ?? "") || SELL.test(row[at] ?? "")).length);
    if (!says(columns.side)) {
      const best = table[i].map((_, at) => at).reduce((a, b) => (says(b) > says(a) ? b : a), 0);
      if (says(best)) columns.side = best;
    }
    if (columns.side !== undefined) return { header: i, columns };
  }
  return null;
}

const number = (text: string | undefined) => {
  const found = (text ?? "").replace(/[,₹\s]/g, "").match(/^(?:inr|rs\.?)?(-?\d*\.?\d+(?:e-?\d+)?)/i);
  return found ? Math.abs(Number(found[1])) : NaN;
};

const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";
// Day first, as written in India. A time marked UTC or Z is moved to India time.
export function parseDate(text: string): string | null {
  const s = text.trim();
  let y = 0;
  let m = 0;
  let d = 0;
  let found = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (found) [y, m, d] = [Number(found[1]), Number(found[2]), Number(found[3])];
  else if ((found = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) {
    [d, m, y] = [Number(found[1]), Number(found[2]), Number(found[3])];
    if (m > 12 && d <= 12) [d, m] = [m, d];
  } else if ((found = s.match(/^(\d{1,2})[-\s]([a-z]{3})[a-z]*[-,\s]+(\d{4}|\d{2})(?!\d)/i))) [d, m, y] = [Number(found[1]), MONTHS.indexOf(found[2].toLowerCase()) / 3 + 1, Number(found[3])];
  else if ((found = s.match(/^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i))) [m, d, y] = [MONTHS.indexOf(found[1].toLowerCase()) / 3 + 1, Number(found[2]), Number(found[3])];
  else return null;
  if (y < 100) y += 2000;
  if (y < 2009 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${y}-${two(m)}-${two(d)}`;
  const clock = s.slice(found[0].length).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(am|pm)?/i);
  if (!clock) return day;
  let h = Number(clock[1]);
  if (clock[4]) h = (h % 12) + (/pm/i.test(clock[4]) ? 12 : 0);
  if (h > 23 || Number(clock[2]) > 59) return day;
  const at = `${day}T${two(h)}:${clock[2]}:${clock[3] ?? "00"}`;
  return /(z|utc|gmt|\+00:?00)\)?$/i.test(s) ? new Date(Date.parse(`${at}Z`) + 330 * 60_000).toISOString().slice(0, 19) : at;
}

// "BTC/INR" and "BTCINR" are BTC. null: the price is not in rupees, so the row cannot be used as it is.
export function coinOf(text: string): string | null {
  const s = text.trim().toUpperCase();
  const [base, quote] = s.split(/[-_/\s]+/);
  if (quote) return quote === "INR" ? base : /^(USDT|USDC|USD|BTC|ETH|BNB|WRX|BUSD)$/.test(quote) ? null : base;
  const pair = s.match(/^([A-Z0-9]{2,})(INR|USDT|USDC|BUSD)$/);
  return pair ? (pair[2] === "INR" ? pair[1] : null) : s || null;
}

export interface ReadResult {
  trades: Trade[];
  // Why rows were left out, with how many.
  skipped: Record<string, number>;
  // Rows whose total is far from quantity × price: perhaps a wrong column.
  odd: number;
}

// every: the file has no column for it, and the visitor said that all rows are purchases (or sales).
export function readTrades(table: string[][], header: number, columns: Columns, every?: Side): ReadResult {
  const trades: Trade[] = [];
  const skipped: Record<string, number> = {};
  let odd = 0;
  const skip = (why: string) => {
    skipped[why] = (skipped[why] ?? 0) + 1;
  };
  const at = (row: string[], field: Field) => (columns[field] === undefined ? undefined : row[columns[field] as number]);
  for (const row of table.slice(header + 1)) {
    const when = parseDate(at(row, "date") ?? "");
    const sideText = at(row, "side") ?? "";
    const side = every ?? (BUY.test(sideText) ? "buy" : SELL.test(sideText) ? "sell" : null);
    const coin = coinOf(at(row, "coin") ?? "");
    const qty = number(at(row, "qty"));
    const total = number(at(row, "total"));
    const byPrice = qty * number(at(row, "price"));
    const inr = Number.isNaN(total) ? byPrice : total;
    const match = at(row, "match");
    if (!when) skip("the date could not be read");
    else if (!side) skip("not a buy or a sale");
    else if (!coin) skip("the price is not in rupees");
    else if (!(qty > 0) || !(inr >= 0)) skip("the quantity or the amount is missing");
    else {
      if (byPrice > 0 && Math.abs(inr - byPrice) > byPrice * 0.05 + 1) odd++;
      trades.push({ at: when, side, coin, qty, inr, tds: side === "sell" ? number(at(row, "tds")) || 0 : 0, ...(match ? { match } : {}) });
    }
  }
  return { trades, skipped, odd };
}

// A tax report has one row for each sale, with its purchase: date of acquisition, date of transfer, cost, consideration.
export function readMatched(table: string[][], mark: string): ReadResult | null {
  for (let i = 0; i < Math.min(table.length, 40); i++) {
    const find = (words: RegExp, not = /price|per (unit|coin)|\btds\b|fee|gain|loss|profit/i) => table[i].findIndex((name) => words.test(name) && !not.test(name));
    const bought = find(/(acqui|purchase|buy|bought).*(date|time)|(date|time).*(acqui|purchase|buy|bought)/i);
    const sold = find(/(transfer|sale|sell|sold).*(date|time)|(date|time).*(transfer|sale|sell|sold)/i);
    const cost = find(/\bcost\b|(buy|purchase|acquisition).*(value|amount|total)/i);
    const received = find(/consideration|(sale|sell|transfer).*(value|amount|total)|received/i);
    if (bought < 0 || sold < 0 || cost < 0 || received < 0) continue;
    const { coin, qty, tds } = columnsOf(table[i]);
    const trades: Trade[] = [];
    const skipped: Record<string, number> = {};
    table.slice(i + 1).forEach((row, at) => {
      const day = parseDate(row[sold] ?? "");
      const from = parseDate(row[bought] ?? "");
      const inr = number(row[received]);
      const paid = number(row[cost]);
      const units = qty === undefined ? 1 : number(row[qty]);
      const name = coin === undefined ? "VDA" : coinOf(row[coin] ?? "");
      if (!day || !(inr >= 0) || !(units > 0) || !name) {
        const why = !day ? "the date could not be read" : !name ? "the price is not in rupees" : "the quantity or the amount is missing";
        skipped[why] = (skipped[why] ?? 0) + 1;
        return;
      }
      const match = `${mark}${at + 1}`;
      // Only the days count here: a time zone or a rounded time must not put the purchase after its own sale.
      if (from && paid >= 0) trades.push({ at: dayOf(from), side: "buy", coin: name, qty: units, inr: paid, tds: 0, match });
      trades.push({ at: dayOf(day), side: "sell", coin: name, qty: units, inr, tds: tds === undefined ? 0 : number(row[tds]) || 0, match });
    });
    return { trades, skipped, odd: 0 };
  }
  return null;
}

// Trades that are in the list already (the same file added twice, or the same trades on two sheets) are left out.
export function newOnly(have: Trade[], more: Trade[]): Trade[] {
  const id = (t: Trade) => [t.at, t.side, t.coin, t.qty, t.inr, t.match ? "m" : ""].join("|");
  const left = new Map<string, number>();
  for (const t of have) left.set(id(t), (left.get(id(t)) ?? 0) + 1);
  return more.filter((t) => {
    const n = left.get(id(t)) ?? 0;
    if (n) left.set(id(t), n - 1);
    return !n;
  });
}

export type FileResult = (ReadResult & { choose?: undefined }) | { choose: { table: string[][]; header: number; columns: Columns } } | null;
// One file: its sheets (a CSV or a PDF has one). choose: the visitor has to say what the columns are.
export function readTables(tables: string[][][], mark: string): FileResult {
  const sum = (parts: ReadResult[]): ReadResult => {
    const all: ReadResult = { trades: [], skipped: {}, odd: 0 };
    for (const part of parts) {
      all.trades.push(...newOnly(all.trades, part.trades));
      all.odd += part.odd;
      for (const [why, n] of Object.entries(part.skipped)) all.skipped[why] = (all.skipped[why] ?? 0) + n;
    }
    return all;
  };
  const usable = tables.map((table) => ({ table, found: readMatched(table, mark) ? null : findColumns(table) })).filter((t) => t.found && (t.found.columns.coin !== undefined && (t.found.columns.total !== undefined || t.found.columns.price !== undefined)));
  const listed = sum(usable.map(({ table, found }) => readTrades(table, found!.header, found!.columns)));
  if (listed.trades.length) return listed;
  const matched = sum(tables.map((table, at) => readMatched(table, `${mark}${at + 1}-`)).filter((part) => part !== null));
  if (matched.trades.length) return matched;
  if (Object.keys(listed.skipped).length) return listed;
  const table = tables.reduce((a, b) => (b.length > a.length ? b : a), []);
  // The heading row: the first one with the most known words, else the first wide row.
  const score = table.slice(0, 40).map((row) => Object.keys(columnsOf(row)).length * 100 + Math.min(row.filter(Boolean).length, 50));
  const header = score.indexOf(Math.max(...score));
  if (table.length < 2 || header < 0 || table[header].filter(Boolean).length < 3 || header >= table.length - 1) return null;
  return { choose: { table, header, columns: findColumns(table)?.columns ?? columnsOf(table[header]) } };
}

// ---- writing a file. A text that a spreadsheet would run as a formula is made plain.
const safe = (value: string | number) => {
  const s = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: (string | number)[][]) => `\uFEFF${rows.map((row) => row.map(safe).join(",")).join("\r\n")}\r\n`;
export const TRADE_HEADINGS = ["Date", "Type", "Coin", "Quantity", "Total INR", "TDS INR"];
export const tradesCsv = (trades: Trade[]) => {
  const matched = trades.some((t) => t.match);
  return toCsv([matched ? [...TRADE_HEADINGS, "Matched row"] : TRADE_HEADINGS, ...trades.map((t) => [t.at.replace("T", " "), t.side, t.coin, t.qty, t.inr, t.tds, ...(matched ? [t.match ?? ""] : [])])]);
};
