"use client";

import { useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatStamp } from "@/lib/format";
import type { GmailStatementRow, StatementRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { ChevronIcon } from "./icons";
import StateMessage from "./StateMessage";
import StatementAccept from "./StatementAccept";
import styles from "./StatementList.module.css";

type Filter = "all" | "waiting" | "accepted" | "empty";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "waiting", label: "To accept" },
  { key: "accepted", label: "Accepted" },
  { key: "empty", label: "No rows" },
];

// The figure shown on the right of a statement, in this order: what is due on a card, else a balance.
const HEADLINE = ["Total Amount Due", "Closing Balance", "Statement Balance", "Opening Balance"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const isCard = (source: string) => /card|^\d{4}x{4,}/i.test(source);

// "5280XXXXXXXXXX29 22-04-2026 407" is a card statement: shown as "Card ••29 · 22 Apr 2026". Other names lose their underscores and start with a capital.
function nameOf(source: string): string {
  const masked = /^\d{4}X{4,}(\d{2,4})[ _-]+(\d{2})-(\d{2})-(\d{4})/i.exec(source);
  if (masked) return `Card ••${masked[1]} · ${Number(masked[2])} ${MONTHS[Number(masked[3]) - 1] ?? ""} ${masked[4]}`;
  const spaced = source.replace(/_/g, " ").replace(/\s*statement\s*[-–]\s*/i, " · ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// The file date is the date Gmail gave the mail. A statement read before that date was kept shows the day it was read instead, until the next read fills in the real one.
function dateText(row: GmailStatementRow): string {
  const received = row.receivedAt ? Date.parse(row.receivedAt) : NaN;
  const read = row.readAt ? Date.parse(row.readAt) : NaN;
  if (!Number.isNaN(received) && !(Number.isFinite(read) && Math.abs(received - read) < 3600000)) return `File date ${formatDay(row.receivedAt?.slice(0, 10))}`;
  return row.readAt ? `Read ${formatStamp(row.readAt)}` : "";
}

const stateOf = (row: GmailStatementRow): Exclude<Filter, "all"> => ((row.rowCount ?? 0) === 0 ? "empty" : row.acceptedAt ? "accepted" : "waiting");

// The rows of one statement, loaded when it is opened: day, what it was, and the amount out (red) or in (green). A row the reader was not sure of is marked "check".
function Items({ id }: { id: string }) {
  const { data, loading, error, reload } = useApi<StatementRow[]>(ENDPOINTS.gmail.statementRows, { id });
  if (loading && !data) return <StateMessage kind="loading" text="Loading the items…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The items could not be loaded."} onRetry={reload} />;
  if (data.length === 0) return <p className={styles.none}>No items were found in this statement.</p>;
  const out = data.filter((row) => row.debit).reduce((sum, row) => sum + row.amount, 0);
  const into = data.filter((row) => !row.debit).reduce((sum, row) => sum + row.amount, 0);
  return (
    <>
      <p className={styles.totals}>
        <span>{plural(data.length, "item", "items")}</span>
        <span className={styles.out}>Out {formatMoney(out)}</span>
        <span className={styles.in}>In {formatMoney(into)}</span>
      </p>
      <ul className={styles.items}>
        {data.map((row, index) => (
          <li key={`${row.day}-${index}`} className={styles.item}>
            <span className={styles.day}>{formatDay(row.day)}</span>
            <span className={styles.what}>
              {row.description}
              {row.sure ? null : <i className={styles.check}>check</i>}
            </span>
            <b className={row.debit ? styles.out : styles.in}>{row.debit ? "−" : "+"}{formatMoney(row.amount)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Statement({ row, onAccepted }: { row: GmailStatementRow; onAccepted: () => void }) {
  const [open, setOpen] = useState(false);
  const state = stateOf(row);
  const figures = Object.entries(row.figures ?? {});
  const headlineLabel = HEADLINE.find((label) => row.figures?.[label]);
  const headline = headlineLabel ? row.figures[headlineLabel] : null;
  const rows = row.rowCount ?? 0;
  const card = isCard(row.source);
  return (
    <li className={`${styles.statement} ${open ? styles.statementOpen : ""} ${state === "empty" ? styles.quiet : ""}`}>
      <button type="button" className={styles.head} aria-expanded={open} onClick={() => setOpen((now) => !now)}>
        <span className={`${styles.icon} ${card ? styles.card : styles.bank}`} aria-hidden="true">{card ? "💳" : "🏦"}</span>
        <span className={styles.title}>
          <b>{nameOf(row.source)}</b>
          <small>{dateText(row)}</small>
        </span>
        <span className={styles.side}>
          {headline ? <b className={styles.figure}>{headline}<small>{headlineLabel === "Total Amount Due" ? "due" : headlineLabel?.toLowerCase().replace(/^closing |^statement |^opening /, "")}</small></b> : null}
          <span className={`${styles.chip} ${state === "waiting" ? styles.chipWait : state === "accepted" ? styles.chipDone : ""}`}>
            {state === "waiting" ? `${plural(rows, "item", "items")} to accept` : state === "accepted" ? "Accepted" : "Figures only"}
          </span>
        </span>
        <span className={`${styles.chev} ${open ? styles.chevOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
      </button>
      {open ? (
        <div className={styles.body}>
          {figures.length > 0 ? (
            <dl className={styles.figures}>
              {figures.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          ) : null}
          {rows > 0 ? <Items id={row.id} /> : <p className={styles.none}>This statement has no transaction items.</p>}
          {rows > 0 ? (
            <div className={styles.accept}>
              <StatementAccept id={row.id} label={row.source} rowCount={rows} acceptedAt={row.acceptedAt} cardPayments={Boolean(row.figures?.["Card payments"])} onDone={onAccepted} />
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

// "Your statements": one card per statement, newest file first, with what it is, its file date, its main figure and whether its items wait for Accept. Tap a statement to see its figures
// and every item in it, and to accept it. The chips narrow the list to the statements that need you.
export default function StatementList({ rows, onAccepted }: { rows: GmailStatementRow[]; onAccepted: () => void }) {
  const [filter, setFilter] = useState<Filter>(() => (rows.some((row) => stateOf(row) === "waiting") ? "waiting" : "all"));
  const count = (key: Filter) => (key === "all" ? rows.length : rows.filter((row) => stateOf(row) === key).length);
  const shown = filter === "all" ? rows : rows.filter((row) => stateOf(row) === filter);
  return (
    <section className={styles.block} aria-label="Your statements">
      <div className={styles.top}>
        <h4>Your statements</h4>
        <span className={styles.hint}>Tap a statement to see its items.</span>
      </div>
      <div className={styles.filters} role="group" aria-label="Show">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" className={`${styles.filter} ${filter === item.key ? styles.filterOn : ""}`} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>
            {item.label} <span>{count(item.key)}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? <p className={styles.none}>Nothing here.</p> : null}
      <ul className={styles.list}>
        {shown.map((row, index) => (
          <Statement key={row.id ?? `${index}-${row.source}`} row={row} onAccepted={onAccepted} />
        ))}
      </ul>
    </section>
  );
}
