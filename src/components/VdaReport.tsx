"use client";

import { useMemo, useRef, useState } from "react";

import { FileProblem, readTablesOf } from "@/lib/readFile";
import { CESS_PERCENT, TAX_PERCENT, dayOf, makeReport, newOnly, readTables, readTrades, toCsv, tradesCsv, yearOf } from "@/lib/vda";
import type { Columns, Field, ReadResult, Side, Trade } from "@/lib/vda";
import OpenFrame from "./OpenFrame";
import styles from "./VdaReport.module.css";

const YEARS = ["2025-26", "2026-27", "2024-25"];
const HEADS = ["Capital gains", "Business income"];
const SHOWN = 50;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TRADES = 20_000;
const FIRST_DAY = "2009-01-01";
const EXAMPLE: Trade[] = [
  { at: "2025-04-12", side: "buy", coin: "BTC", qty: 0.02, inr: 140_000, tds: 0 },
  { at: "2025-08-20", side: "buy", coin: "ETH", qty: 0.5, inr: 180_000, tds: 0 },
  { at: "2025-11-05", side: "sell", coin: "BTC", qty: 0.015, inr: 135_000, tds: 1_350 },
  { at: "2026-01-18", side: "sell", coin: "ETH", qty: 0.5, inr: 150_000, tds: 1_500 },
];

// What the visitor chooses when the file's headings are not known.
const ASKED: [Field, string][] = [
  ["date", "Date"],
  ["side", "Buy or sell"],
  ["coin", "Coin"],
  ["qty", "Quantity"],
  ["total", "Total in ₹"],
  ["price", "Price of one in ₹, if there is no total"],
  ["tds", "TDS, if any"],
];
interface Choose {
  table: string[][];
  header: number;
  columns: Columns;
  every?: Side;
}

// Made once: a report can have thousands of rows.
const WHOLE = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const PARTS = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 8 });
const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const rupees = (n: number) => `${n < 0 ? "−" : ""}₹${WHOLE.format(Math.abs(Math.round(n)))}`;
const amount = (n: number) => PARTS.format(n);
const day = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const decimals = (text: string) => text.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
const many = (n: number, one: string, more: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : more}`;

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function VdaReport({ embed = false }: { embed?: boolean }) {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [example, setExample] = useState(false);
  const [year, setYear] = useState(YEARS[0]);
  const [head, setHead] = useState(HEADS[0]);
  const [side, setSide] = useState<Side>("buy");
  const [coin, setCoin] = useState("");
  const [date, setDate] = useState("");
  const [qty, setQty] = useState("");
  const [inr, setInr] = useState("");
  const [tds, setTds] = useState("");
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [locked, setLocked] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [choose, setChoose] = useState<Choose | null>(null);
  const [reading, setReading] = useState(false);
  const [allTrades, setAllTrades] = useState(false);
  const [allRows, setAllRows] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const files = useRef(0);
  const report = useMemo(() => makeReport(trades, year), [trades, year]);
  const otherYears = [...new Set(trades.filter((t) => t.side === "sell").map((t) => yearOf(dayOf(t.at))))].filter((y) => y !== year).sort();

  // The example goes away with the first real trade.
  const add = (more: Trade[]) => {
    setTrades((now) => [...(example ? [] : now), ...more]);
    setExample(false);
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setNote("");
    const name = coin.trim().toUpperCase();
    if (!name) return setProblem("Enter the coin, for example BTC.");
    if (!date || date < FIRST_DAY || date > today()) return setProblem("Enter the date of the trade. It cannot be after today.");
    if (!(Number(qty) > 0)) return setProblem("Enter how much of the coin.");
    if (inr === "" || !(Number(inr) >= 0)) return setProblem("Enter the total amount in rupees.");
    setProblem("");
    add([{ at: date, side, coin: name, qty: Number(qty), inr: Number(inr), tds: side === "sell" ? Number(tds) || 0 : 0 }]);
    setQty("");
    setInr("");
    setTds("");
  }

  function take({ trades: found, skipped, odd }: ReadResult) {
    const have = example ? [] : trades;
    const more = newOnly(have, found);
    if (have.length + more.length > MAX_TRADES) return setProblem(`Up to ${MAX_TRADES.toLocaleString("en-IN")} trades can be used at one time.`);
    if (more.length) add(more);
    const said = [`${many(more.length, "trade", "trades")} added from the file. Check them against the file.`];
    if (found.length > more.length) said.push(`${many(found.length - more.length, "trade was", "trades were")} in the list already.`);
    for (const [why, n] of Object.entries(skipped)) said.push(`${many(n, "row", "rows")} left out: ${why}.`);
    if (odd) said.push(`In ${many(odd, "row", "rows")} the total is not close to quantity × price. Check these.`);
    setNote(said.join(" "));
  }

  async function read(chosen: File | undefined, key = "") {
    if (file.current) file.current.value = "";
    if (!chosen) return;
    setNote("");
    setProblem("");
    setChoose(null);
    if (!key) setLocked(null);
    if (chosen.size > MAX_BYTES) return setProblem("The file is larger than 10 MB. Choose a shorter period.");
    setReading(true);
    try {
      const tables = await readTablesOf(chosen, key);
      setLocked(null);
      setPassword("");
      const result = readTables(tables, `${++files.current}-`);
      if (!result) setProblem("No table of trades was found in this file. Choose the trade report of your exchange, or fill the empty file below.");
      else if (result.choose) setChoose(result.choose);
      else take(result);
    } catch (e) {
      if (e instanceof FileProblem && e.password) setLocked(chosen);
      setProblem(e instanceof FileProblem ? e.message : "This file could not be read. Download it again, or choose the Excel or CSV report.");
    } finally {
      setReading(false);
    }
  }

  function useColumns() {
    if (!choose) return;
    const { table, header, columns, every } = choose;
    const has = (field: Field) => columns[field] !== undefined;
    if (!has("date") || !(has("side") || every) || !has("coin") || !has("qty") || !(has("total") || has("price"))) return setProblem("Choose the date, buy or sell, coin, quantity, and the total or the price.");
    const result = readTrades(table, header, columns, has("side") ? undefined : every);
    setProblem("");
    if (!result.trades.length) return setProblem("No trade could be read with these columns. Choose other columns.");
    setChoose(null);
    take(result);
  }

  const clear = () => {
    setTrades([]);
    setExample(false);
    setNote("");
    setProblem("");
    setChoose(null);
    setLocked(null);
  };

  const saveReport = () =>
    save(
      `schedule-vda-${year}.csv`,
      toCsv([
        ["Sl. No.", "Coin", "Quantity", "Date of acquisition", "Date of transfer", "Head", "Cost of acquisition", "Consideration received", "Income (loss is nil)"],
        ...report.rows.map((r, i) => [i + 1, r.coin, r.qty, r.bought ?? "Not entered", r.sold, head, r.cost, r.received, r.income]),
        [],
        ["Total income", report.income],
        [`Tax ${TAX_PERCENT}%`, report.tax],
        [`Cess ${CESS_PERCENT}%`, report.cess],
        ["TDS already cut", report.tds],
        ["Left to pay (minus: extra TDS)", report.balance],
      ]),
    );

  const listed = trades.map((t, i) => ({ t, i })).sort((a, b) => (a.t.at < b.t.at ? 1 : a.t.at > b.t.at ? -1 : b.i - a.i));

  return (
    <OpenFrame title="Free VDA Tax Report Generator" embed={embed}>
      <p className={styles.sub}>
        Crypto tax report for your income tax return. <b>Free, no login.</b> Your trades stay on this device; nothing is sent to us.
      </p>

      <section className={`${styles.card} ${styles.screen}`}>
        <h2>1. Add your trades</h2>
        <form onSubmit={submit} noValidate>
          <div className={styles.sides} role="group" aria-label="Buy or sell">
            {(["buy", "sell"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
                {s === "buy" ? "I bought" : "I sold"}
              </button>
            ))}
          </div>
          <div className={styles.fields}>
            <label>
              Coin
              <input id="vda-coin" value={coin} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="BTC" onChange={(e) => setCoin(e.target.value)} />
            </label>
            <label>
              Date
              <input id="vda-date" type="date" value={date} min={FIRST_DAY} max={today()} suppressHydrationWarning onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              Quantity
              <input id="vda-qty" inputMode="decimal" value={qty} maxLength={24} autoComplete="off" placeholder="0.01" onChange={(e) => setQty(decimals(e.target.value))} />
            </label>
            <label>
              {side === "buy" ? "Total paid (₹)" : "Total received (₹)"}
              <input id="vda-inr" inputMode="decimal" value={inr} maxLength={16} autoComplete="off" placeholder="70000" onChange={(e) => setInr(decimals(e.target.value))} />
            </label>
            {side === "sell" ? (
              <label>
                TDS cut (₹), if any
                <input id="vda-tds" inputMode="decimal" value={tds} maxLength={14} autoComplete="off" placeholder="700" onChange={(e) => setTds(decimals(e.target.value))} />
              </label>
            ) : null}
          </div>
          <p className={styles.hint}>{side === "buy" ? "Add every purchase, also from earlier years. Leave out fees: they cannot be deducted." : "Enter the sale amount before the 1% TDS. Swapping one coin for another is a sale of the first and a purchase of the second."}</p>
          <button type="submit" className={styles.main}>
            Add this trade
          </button>
        </form>
        <div className={styles.or}>
          <button type="button" disabled={reading} onClick={() => file.current?.click()}>
            {reading ? "Reading the file…" : "Upload Excel, PDF or CSV"}
          </button>
          <button type="button" onClick={() => save("vda-trades.csv", tradesCsv([]))}>
            Get an empty file
          </button>
          {trades.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                setTrades(EXAMPLE);
                setExample(true);
                setYear(YEARS[0]);
                setProblem("");
                setNote("");
              }}
            >
              Show an example
            </button>
          ) : null}
          <input ref={file} type="file" accept=".xlsx,.xls,.pdf,.csv,.txt,.tsv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain" hidden onChange={(e) => read(e.target.files?.[0])} />
        </div>
        <div aria-live="polite">
          {problem ? <p className={styles.problem}>{problem}</p> : null}
          {note ? <p className={styles.note}>{note}</p> : null}
        </div>
        {locked ? (
          <form
            className={styles.or}
            onSubmit={(e) => {
              e.preventDefault();
              read(locked, password);
            }}
          >
            <input id="vda-password" type="password" aria-label="Password of the PDF" placeholder="Password of the PDF" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="submit" disabled={!password || reading}>
              Open the PDF
            </button>
          </form>
        ) : null}
        {choose ? (
          <div className={styles.choose}>
            <h3>What is in each column?</h3>
            <p className={styles.hint}>The headings of this file are new to us. Choose the column for each, then add the trades.</p>
            <div className={styles.fields}>
              {ASKED.map(([field, name]) => (
                <label key={field}>
                  {name}
                  <select
                    value={choose.columns[field] ?? (field === "side" ? (choose.every ?? "") : "")}
                    onChange={(e) => {
                      const v = e.target.value;
                      const all = v === "buy" || v === "sell" ? v : undefined;
                      setChoose({ ...choose, columns: { ...choose.columns, [field]: v === "" || all ? undefined : Number(v) }, every: field === "side" ? all : choose.every });
                    }}
                  >
                    <option value="">Not chosen</option>
                    {field === "side" ? (
                      <>
                        <option value="buy">All rows are purchases</option>
                        <option value="sell">All rows are sales</option>
                      </>
                    ) : null}
                    {choose.table[choose.header].map((heading, at) => {
                      const sample = choose.table[choose.header + 1]?.[at];
                      return heading || sample ? (
                        <option key={at} value={at}>
                          {(heading || `Column ${at + 1}`).slice(0, 40)}
                          {sample ? ` (${sample.slice(0, 24)})` : ""}
                        </option>
                      ) : null;
                    })}
                  </select>
                </label>
              ))}
            </div>
            <div className={styles.or}>
              <button type="button" className={styles.main} onClick={useColumns}>
                Add these trades
              </button>
              <button type="button" onClick={() => setChoose(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {trades.length ? (
        <section className={`${styles.card} ${styles.screen}`}>
          <div className={styles.top}>
            <h2>{example ? "Example trades" : many(trades.length, "trade", "trades")}</h2>
            <span>
              {example ? null : (
                <button type="button" onClick={() => save("vda-trades.csv", tradesCsv(trades))}>
                  Save my list
                </button>
              )}
              <button type="button" onClick={clear}>
                {example ? "Remove example" : "Clear all"}
              </button>
            </span>
          </div>
          <ul className={styles.trades}>
            {(allTrades ? listed : listed.slice(0, 5)).map(({ t, i }) => (
              <li key={i}>
                <span>
                  <b>{t.side === "buy" ? "Bought" : "Sold"}</b> {amount(t.qty)} {t.coin}
                  <small>{day(dayOf(t.at))}</small>
                </span>
                <span>
                  {rupees(t.inr)}
                  {t.tds ? <small>TDS {rupees(t.tds)}</small> : null}
                </span>
                <button type="button" aria-label={`Remove ${t.coin} of ${day(dayOf(t.at))}`} onClick={() => setTrades((now) => now.filter((_, at) => at !== i))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          {listed.length > 5 ? (
            <button type="button" className={styles.more} onClick={() => setAllTrades(!allTrades)}>
              {allTrades ? "Show fewer" : `Show all ${listed.length.toLocaleString("en-IN")}`}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className={`${styles.card} ${styles.report}`}>
        <div className={styles.top}>
          <h2>
            <span className={styles.screen}>2. </span>Your report
          </h2>
          <span className={styles.screen}>
            <select id="vda-year" aria-label="Financial year" value={year} onChange={(e) => setYear(e.target.value)}>
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
            <select id="vda-head" aria-label="Head of income" value={head} onChange={(e) => setHead(e.target.value)}>
              {HEADS.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </span>
        </div>
        <p className={styles.paper}>
          Schedule VDA, financial year {year} (1 April to 31 March). Head: {head}. Made with the free tool on rupeekanakku-in.blogspot.com.
        </p>
        {report.rows.length === 0 ? (
          <p className={styles.sub}>
            {trades.length === 0 ? "Add a purchase and a sale to see your tax." : `No sale in ${year}. Only buying and holding is not taxed.`}
            {otherYears.length ? ` You have sales in ${otherYears.join(", ")}: change the year above.` : null}
          </p>
        ) : (
          <>
            <p className={styles.big}>
              <b>{rupees(Math.abs(report.balance))}</b> {report.balance >= 0 ? "crypto tax left to pay" : "extra TDS: counts for your other tax, or comes back as a refund"}
            </p>
            <dl className={styles.sums}>
              <div>
                <dt>Profit that is taxed</dt>
                <dd>{rupees(report.income)}</dd>
              </div>
              <div>
                <dt>Tax at {TAX_PERCENT}%</dt>
                <dd>{rupees(report.tax)}</dd>
              </div>
              <div>
                <dt>Cess at {CESS_PERCENT}% of the tax</dt>
                <dd>{rupees(report.cess)}</dd>
              </div>
              <div>
                <dt>TDS already cut</dt>
                <dd>{rupees(-report.tds)}</dd>
              </div>
            </dl>
            {report.losses ? <p className={styles.note}>Losses of {rupees(report.losses)} are not counted. The rule does not let a crypto loss reduce a crypto profit or any other income.</p> : null}
            {report.uncovered.length ? <p className={styles.problem}>More {report.uncovered.join(", ")} was sold than bought in your list, so the cost of that part is taken as ₹0. Add the missing purchase to lower the tax.</p> : null}
            {otherYears.length ? <p className={`${styles.note} ${styles.screen}`}>You also have sales in {otherYears.join(", ")}. Change the year to see them.</p> : null}
            <h3>Schedule VDA rows</h3>
            <table>
              <thead>
                <tr>
                  <th>Coin</th>
                  <th>Bought</th>
                  <th>Sold</th>
                  <th>Cost</th>
                  <th>Received</th>
                  <th>Income</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, i) => (
                  <tr key={i} className={!allRows && i >= SHOWN ? styles.later : undefined}>
                    <td>
                      <b>{r.coin}</b> {amount(r.qty)}
                    </td>
                    <td data-label="Bought">{r.bought ? day(r.bought) : "Not entered"}</td>
                    <td data-label="Sold">{day(r.sold)}</td>
                    <td data-label="Cost">{rupees(r.cost)}</td>
                    <td data-label="Received">{rupees(r.received)}</td>
                    <td data-label="Income">{r.loss ? "Nil (loss)" : rupees(r.income)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total</td>
                  <td data-label="Cost">{rupees(report.cost)}</td>
                  <td data-label="Received">{rupees(report.received)}</td>
                  <td data-label="Income">{rupees(report.income)}</td>
                </tr>
              </tfoot>
            </table>
            {report.rows.length > SHOWN ? (
              <button type="button" className={`${styles.more} ${styles.screen}`} onClick={() => setAllRows(!allRows)}>
                {allRows ? "Show fewer" : `Show all ${report.rows.length.toLocaleString("en-IN")} rows`}
              </button>
            ) : null}
            <div className={`${styles.or} ${styles.screen}`}>
              <button type="button" className={styles.main} onClick={() => window.print()}>
                Print or save as PDF
              </button>
              <button type="button" onClick={saveReport}>
                Download for Excel (CSV)
              </button>
            </div>
          </>
        )}
      </section>

      <p className={styles.small}>
        How it is worked out: the coins bought first are taken as sold first. The law does not name a method for this, so ask your tax adviser if you use another one. Surcharge (total income over ₹50 lakh), gifts, mining, staking rewards and futures are not covered. This is an estimate for learning, not tax advice. Check it with your exchange&apos;s report and your AIS before you file.
      </p>
    </OpenFrame>
  );
}
