"use client";

import Link from "next/link";
import { useState } from "react";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatStamp } from "@/lib/format";
import type { PriceHistory as PriceHistoryData, PriceHistoryRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import { ChevronIcon } from "./icons";
import Panel from "./Panel";
import PriceChart from "./PriceChart";
import styles from "./PriceHistory.module.css";
import Stack from "./Stack";
import StateMessage from "./StateMessage";

const plural = (count: number, one: string, many: string) => `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;

// "13 months 20 days": from the oldest stored close to the newest.
function span(first: string | null, last: string | null): string {
  if (!first || !last) return "—";
  const a = new Date(first);
  const b = new Date(last);
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  let days = b.getUTCDate() - a.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) return "—";
  const parts = [months > 0 ? plural(months, "month", "months") : "", days > 0 ? plural(days, "day", "days") : ""].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : "1 day";
}

type Level = "enough" | "short" | "none";
const level = (row: PriceHistoryRow, minDays: number): Level => (row.days >= minDays ? "enough" : row.days > 0 ? "short" : "none");
const LABELS: Record<Level, string> = { enough: "Enough", short: "Short", none: "None" };

function Row({ row, minDays }: { row: PriceHistoryRow; minDays: number }) {
  const state = level(row, minDays);
  const [open, setOpen] = useState(false);
  const chartId = `price-chart-${row.symbol}`;
  return (
    <li className={styles.row}>
      <span className={styles.stock}>
        <b>{row.symbol}</b>
        <small>{[row.name !== row.symbol ? row.name : "", row.exchange].filter(Boolean).join(" · ")}</small>
      </span>
      <span className={styles.cell} data-label="Daily closes"><b>{row.days.toLocaleString("en-IN")}</b></span>
      <span className={styles.cell} data-label="From">{row.firstDay ? formatDay(row.firstDay) : "—"}</span>
      <span className={styles.cell} data-label="To">{row.lastDay ? formatDay(row.lastDay) : "—"}</span>
      <span className={styles.cell} data-label="Covers">{span(row.firstDay, row.lastDay)}</span>
      <span className={`${styles.badge} ${styles[state]}`}>{LABELS[state]}</span>
      <button type="button" className={`${styles.chartBtn} ${open ? styles.chartBtnOn : ""}`} aria-expanded={open} aria-controls={chartId} disabled={row.days < 2} onClick={() => setOpen((now) => !now)} title={row.days < 2 ? "Not enough closes stored to draw a line" : undefined}>
        Chart <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
      </button>
      {open ? (
        <div id={chartId} className={styles.chartArea}>
          <PriceChart symbol={row.symbol} />
        </div>
      ) : null}
      {row.otherRows > 0 ? (
        <small className={styles.other}>{plural(row.otherRows, "live price", "live prices")} read with the holdings, the latest {formatStamp(row.otherLast)}</small>
      ) : null}
    </li>
  );
}

// For every stock the user holds: how many days of daily closes are stored, from which day to which, and how many months that covers. A history is "Enough" when it is long enough for the
// technical figures (a 200 day average needs 200 closes). The closes are fetched from Angel One on My connections.
export default function PriceHistory() {
  const { data, loading, error, reload } = useApi<PriceHistoryData>(ENDPOINTS.investments.priceHistory);

  if (loading && !data) return <StateMessage kind="loading" text="Loading the price history…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The price history could not be loaded."} onRetry={reload} />;

  const stocks = data.stocks;
  const enough = stocks.filter((row) => level(row, data.minDays) === "enough").length;
  const short = stocks.filter((row) => level(row, data.minDays) === "short").length;
  const none = stocks.filter((row) => level(row, data.minDays) === "none").length;
  const total = stocks.reduce((sum, row) => sum + row.days, 0);

  return (
    <Stack>
      <Panel
        page
        title="Price history"
        hint={`The daily closes stored for every stock anyone holds (common market data, the same for all users), from Angel One. A stock someone adds is fetched by itself. ${data.minDays} closes are enough for the technical figures (SMA, RSI, MACD).`}
        aside={
          <span className={styles.actions}>
            <button type="button" className={cardStyles.secondary} onClick={reload}>Refresh</button>
            {data.everyone ? <Link href={`${ROUTES.dataQuality}?tab=angel-one`} className={`${cardStyles.primary} ${styles.link}`}>Fetch or update</Link> : null}
          </span>
        }
      >
        <div className={styles.tiles}>
          <div className={styles.tile}><small>Stocks</small><b>{stocks.length}</b></div>
          <div className={`${styles.tile} ${enough > 0 ? styles.good : ""}`}><small>Enough history</small><b>{enough}</b></div>
          <div className={`${styles.tile} ${short > 0 ? styles.warn : ""}`}><small>Short history</small><b>{short}</b></div>
          <div className={`${styles.tile} ${none > 0 ? styles.bad : ""}`}><small>No history</small><b>{none}</b></div>
          <div className={styles.tile}><small>Closes stored</small><b>{total.toLocaleString("en-IN")}</b></div>
        </div>
        {stocks.length === 0 ? (
          <StateMessage kind="empty" text="No stocks are held yet. Fetch the holdings in To review > From Angel One first." />
        ) : (
          <ul className={styles.list}>
            <li className={styles.head} aria-hidden="true">
              <span>Stock</span>
              <span>Daily closes</span>
              <span>From</span>
              <span>To</span>
              <span>Covers</span>
              <span>History</span>
              <span />
            </li>
            {stocks.map((row) => (
              <Row key={row.symbol} row={row} minDays={data.minDays} />
            ))}
          </ul>
        )}
      </Panel>
    </Stack>
  );
}
