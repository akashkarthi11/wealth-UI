"use client";

import { useEffect, useState } from "react";

import { ENDPOINTS, SEARCH_DEBOUNCE_MS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { StockList } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import StateMessage from "./StateMessage";
import styles from "./StockListPanel.module.css";

const EXCHANGES: [string, string][] = [["", "NSE and BSE"], ["NSE", "NSE"], ["BSE", "BSE"]];

// Every listed share of NSE and BSE, searched by symbol or by the start of a word in its name. The list is the same for everyone and is refreshed once a day on the server.
export default function StockListPanel() {
  const [open, setOpen] = useState(false);

  return (
    <section className={styles.shell}>
      <button type="button" className={styles.toggle} aria-expanded={open} onClick={() => setOpen((now) => !now)}>
        <span className={styles.icon} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        </span>
        <span className={styles.toggleText}>
          <b>All stocks</b>
          <small>Every share on NSE and BSE, from Angel One. Search by symbol or name.</small>
        </span>
        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </button>
      {open ? <StockListBody /> : null}
    </section>
  );
}

function StockListBody() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [exchange, setExchange] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, loading, error, reload } = useApi<StockList>(ENDPOINTS.stocks.search, { query, exchange });
  const total = data?.total ?? 0;

  return (
    <div className={styles.body}>
      <p className={styles.count}>{total > 0 ? `${total.toLocaleString("en-IN")} shares listed. ` : ""}Names are Angel One's short names. The list refreshes once a day.</p>
      <div className={styles.bar}>
        <input className={styles.input} type="search" autoComplete="off" maxLength={40} placeholder="Search by symbol or name" aria-label="Search the stock list" value={text} onChange={(event) => setText(event.target.value)} />
        <select className={styles.select} aria-label="Exchange" value={exchange} onChange={(event) => setExchange(event.target.value)}>
          {EXCHANGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {error && !data ? <StateMessage kind="error" text={error} onRetry={reload} /> : null}
      {!error && !data && loading ? <StateMessage kind="loading" text="Searching…" /> : null}
      {data && total === 0 ? <StateMessage kind="empty" text="The stock list has not been loaded yet. It is filled by the first refresh on the server." /> : null}
      {data && total > 0 && data.stocks.length === 0 ? <StateMessage kind="empty" text="No share matches that search." /> : null}
      {data && data.stocks.length > 0 ? (
        <ul className={styles.list}>
          {data.stocks.map((stock) => (
            <li key={`${stock.exchange}:${stock.token}`} className={styles.item}>
              <span className={styles.main}>
                <b>{stock.symbol}</b>
                <small>{stock.name}</small>
              </span>
              <span className={styles.meta}>
                <span className={styles.badge}>{stock.exchange}</span>
                <small>{stock.lotSize !== null ? `Lot ${stock.lotSize}` : ""}</small>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {data && data.refreshedAt ? <p className={styles.note}>{query === "" ? "Showing the first 50. " : data.stocks.length === 50 ? "Showing the best 50. " : ""}List refreshed {formatStamp(data.refreshedAt)}.</p> : null}
    </div>
  );
}
