"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { BrokerHistoryResult } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import styles from "./PriceHistoryFetch.module.css";

const POLL_MS = 2000;
const DAY = 24 * 60 * 60 * 1000;
const MAX_BACK_DAYS = 1825;
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const IDLE: BrokerHistoryResult = { running: false, stocks: 0, processed: 0, fetched: 0, skipped: 0, failed: 0, stored: 0, days: 0, last: null, note: null };

// The price history fetch of Connections > Common > Angel One (admin only). The prices are common market data, not a user's: one set for every stock anyone holds, fetched with the admin's own Angel One
// login, only the days that are not stored yet. It runs in the background on the server, so this asks where it is every few seconds while it runs, and a reloaded screen finds a running fetch.
export default function PriceHistoryFetch() {
  const [history, setHistory] = useState<BrokerHistoryResult | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [tick, setTick] = useState(0);
  const [from, setFrom] = useState("");
  const now = new Date();
  const earliest = isoDay(new Date(now.getTime() - MAX_BACK_DAYS * DAY));
  const latest = isoDay(new Date(now.getTime() - DAY));
  const fromOk = from === "" || (from >= earliest && from <= latest);

  const load = useCallback(async () => {
    const response = await apiPost<BrokerHistoryResult>(ENDPOINTS.broker.historyStatus);
    setHistory(response.ok && response.data ? response.data : (now) => now ?? IDLE);
    setTick((now) => now + 1);
  }, []);
  const running = history?.running ?? false;
  useEffect(() => {
    if (history === null) {
      void load();
      return;
    }
    if (!running) return;
    const timer = setTimeout(() => void load(), POLL_MS);
    return () => clearTimeout(timer);
  }, [history, running, tick, load]);

  async function start() {
    if (!fromOk) return;
    setStarting(true);
    setError("");
    const result = await apiPost<BrokerHistoryResult>(ENDPOINTS.broker.history, from ? { fromDate: from } : undefined);
    setStarting(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    setHistory(result.data);
  }

  const stored = history && history.days > 0 ? `${history.days} days of daily closes stored, up to ${formatDay(history.last)}.` : "";
  let line: string;
  if (running) line = history && history.stocks > 0 ? `Fetching… ${history.processed} of ${history.stocks} stocks. You can leave this page; it keeps going.` : "Signing in to Angel One…";
  else if (history?.note) line = `${history.note}${history.note.startsWith("Failed") ? "" : "."}${stored ? ` ${stored}` : ""}`;
  else if (stored) line = `${stored} A new fetch only adds the days that are missing.`;
  else line = "Not fetched yet. The technical figures (SMA, RSI, MACD) need about 200 days of daily closes.";

  return (
    <>
      <div className={styles.history}>
        <div className={styles.text}>
          <b>Price history for every stock anyone holds</b>
          <small role="status">{line}</small>
          {running && history && history.stocks > 0 ? (
            <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={history.stocks} aria-valuenow={history.processed} aria-label="Stocks done"><i style={{ width: `${(history.processed / history.stocks) * 100}%` }} /></div>
          ) : null}
        </div>
        <span className={styles.actions}>
          <Link href={ROUTES.priceHistory} className={styles.link}>See each stock ›</Link>
          <label className={styles.from}>
            <span>From</span>
            <input type="date" value={from} min={earliest} max={latest} onChange={(event) => setFrom(event.target.value)} disabled={running || starting} aria-label="Fetch closes from this date (empty: automatic)" />
          </label>
          <button type="button" className={cardStyles.secondary} onClick={start} disabled={running || starting || !fromOk}>{running || starting ? "Fetching…" : "Fetch price history"}</button>
        </span>
      </div>
      <p className={styles.note}>{from ? `Fetches the closes from ${formatDay(from)} to the latest day.` : "From: empty fetches the automatic window (up to 5 years back) and only the days that are missing."} </p>
      <p className={styles.note}>Common to all users: it uses your own Angel One login (saved in My connections) and is stored once per stock.</p>
      {error ? <p className={cardStyles.error} role="status">{error}</p> : null}
    </>
  );
}
