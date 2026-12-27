"use client";

import { useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, isMoneyMasked } from "@/lib/format";
import type { Evidence, EvidenceRun, EvidenceStatement } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import styles from "./EvidencePanel.module.css";
import Panel from "./Panel";
import StateMessage from "./StateMessage";

const POLL_MS = 2000;
const IDLE: EvidenceRun = { running: false, stocks: 0, processed: 0, stored: 0, skipped: 0, none: 0, failed: 0, announcements: 0, announcementsFailed: 0, technicals: 0, technicalsSkipped: 0, note: null };
const CRORE = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PRICE = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TYPE_LABEL: Record<string, string> = { market_price: "price", financial_statement: "financial statement", technical_indicator: "technical figures" };
const missingText = (missing: string) => missing.split(", ").map((type) => TYPE_LABEL[type] ?? type.replace(/_/g, " ")).join(", ");
const crore = (rupees: number | null) => (rupees === null ? "—" : (isMoneyMasked() ? formatMoney(rupees) : `₹${CRORE.format(rupees / 1e7)} cr`));

// "2026-09" as "Sep 2026".
function quarter(period: string | null): string {
  if (!period) return "—";
  const [year, month] = period.split("-");
  const name = MONTHS[Number(month) - 1];
  return name ? `${name} ${year}` : period;
}

function Row({ row }: { row: EvidenceStatement }) {
  const stored = row.status === "stored";
  return (
    <li className={styles.row}>
      <span className={styles.stock}>
        <b>{row.symbol}</b>
        <small>{row.company ?? (stored ? "" : "No statement listed by NSE")}</small>
      </span>
      <span className={styles.cell} data-label="Quarter ended">{quarter(row.period)}{row.consolidated ? <small> · {row.consolidated}</small> : null}</span>
      <span className={styles.cell} data-label="Revenue">{crore(row.revenue)}</span>
      <span className={styles.cell} data-label="Net profit">{crore(row.netProfit)}</span>
      <span className={styles.cell} data-label="EPS">{row.eps === null ? "—" : formatMoney(row.eps)}</span>
      <span className={styles.cell} data-label="Announcements">
        {row.announcements > 0 ? row.announcements : "—"}
        {row.announcements > 0 && row.newestAnnouncementAt ? <small> · newest {formatDay(row.newestAnnouncementAt)}{row.newestAnnouncementCategory ? `, ${row.newestAnnouncementCategory}` : ""}</small> : null}
      </span>
      <span className={styles.cell} data-label="Technicals">
        {row.technicalAsOf ? `RSI ${row.rsi14 === null ? "—" : PRICE.format(row.rsi14)}` : "—"}
        {row.technicalAsOf ? <small> · SMA50 {row.sma50 === null ? "—" : PRICE.format(row.sma50)} · SMA200 {row.sma200 === null ? "—" : PRICE.format(row.sma200)} · MACD {row.macd === null ? "—" : row.macd} · to {formatDay(row.technicalAsOf)}</small> : <small>Needs price history</small>}
      </span>
      <span className={`${styles.badge} ${stored ? styles.on : styles.off}`}>{stored ? "Stored" : "None"}</span>
      <span className={`${styles.badge} ${row.gate === "EVIDENCE_READY" ? styles.on : styles.off}`}>{row.gate === "EVIDENCE_READY" ? "Ready" : row.gate === "DATA_REQUIRED" ? "Data needed" : "—"}</span>
      {row.gate === "DATA_REQUIRED" && row.missing ? <small className={styles.filed}>The Stock Advisor would answer DATA REQUIRED: missing {missingText(row.missing)}.</small> : null}
      {stored && row.filedAt ? <small className={styles.filed}>Filed with NSE {formatDay(row.filedAt)}. Read from the filed XBRL statement.</small> : null}
    </li>
  );
}

// Stock evidence (admin, common to every user): the newest financial statement NSE filed for every stock anyone holds, read from the filed XBRL document, and its recent NSE announcements, each stored once.
// The collection runs in the background on the server and only fetches what is not stored yet; this asks where it is while it runs, and a reloaded screen finds a running one.
export default function EvidencePanel() {
  const list = useApi<Evidence>(ENDPOINTS.evidence.list);
  const reloadList = list.reload;
  const [run, setRun] = useState<EvidenceRun | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    const response = await apiPost<EvidenceRun>(ENDPOINTS.evidence.status);
    setRun(response.ok && response.data ? response.data : (now) => now ?? IDLE);
    setTick((now) => now + 1);
  }, []);
  const running = run?.running ?? false;
  useEffect(() => {
    if (run === null) {
      void load();
      return;
    }
    if (!running) return;
    const timer = setTimeout(() => void load(), POLL_MS);
    return () => clearTimeout(timer);
  }, [run, running, tick, load]);

  // A collection that was running and is not any more: what it stored changes the list.
  const [wasRunning, setWasRunning] = useState(false);
  useEffect(() => {
    if (running) {
      setWasRunning(true);
    } else if (wasRunning) {
      setWasRunning(false);
      reloadList();
    }
  }, [running, wasRunning, reloadList]);

  async function start() {
    setStarting(true);
    setError("");
    const result = await apiPost<EvidenceRun>(ENDPOINTS.evidence.collect);
    setStarting(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    setRun(result.data);
  }

  const shown = run ?? list.data?.run ?? null;
  let line = "Not collected yet.";
  if (running) line = shown && shown.stocks > 0 ? `Collecting… ${shown.processed} of ${shown.stocks} stocks. You can leave this page; it keeps going.` : "Asking NSE…";
  else if (shown?.note) line = `${shown.note}.`;
  const rows = list.data?.statements ?? [];
  const stored = rows.filter((row) => row.status === "stored").length;

  return (
    <Panel
      title="Stock evidence"
      hint="The newest financial statement NSE filed for every stock anyone holds, read from the filed XBRL document, its recent NSE announcements (listing text only) and technical figures (RSI, SMA, MACD) worked out from the stored daily closes. Common to all users; used by the Stock Advisor."
      aside={<button type="button" className={cardStyles.secondary} onClick={start} disabled={running || starting}>{running || starting ? "Collecting…" : "Collect evidence"}</button>}
    >
      <div className={styles.status}>
        <small role="status">{line}</small>
        {running && shown && shown.stocks > 0 ? (
          <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={shown.stocks} aria-valuenow={shown.processed} aria-label="Stocks done"><i style={{ width: `${(shown.processed / shown.stocks) * 100}%` }} /></div>
        ) : null}
      </div>
      {error ? <p className={cardStyles.error} role="status">{error}</p> : null}
      {list.loading && !list.data ? <StateMessage kind="loading" text="Loading the stored statements…" /> : null}
      {list.error && !list.data ? <StateMessage kind="error" text={list.error} onRetry={reloadList} /> : null}
      {list.data ? (
        rows.length === 0 ? (
          <StateMessage kind="empty" text="No stocks are held yet." />
        ) : (
          <>
            <p className={styles.count}>{stored} of {rows.length} stocks have a statement stored. Funds (such as gold and silver ETFs) file no company statement or announcements. Technical figures need the price history (fetch the price history under Connections, Common).</p>
            <ul className={styles.list}>
              <li className={styles.head} aria-hidden="true">
                <span>Stock</span>
                <span>Quarter ended</span>
                <span>Revenue</span>
                <span>Net profit</span>
                <span>EPS</span>
                <span>Announcements</span>
                <span>Technicals</span>
                <span>Statement</span>
                <span>Advisor gate</span>
              </li>
              {rows.map((row) => (
                <Row key={row.symbol} row={row} />
              ))}
            </ul>
          </>
        )
      ) : null}
    </Panel>
  );
}
