"use client";

import { useMemo, useState } from "react";

import { formatDay, formatMoney } from "@/lib/format";
import type { TransactionSummary, TransactionSummaryItem } from "@/lib/types";

import { compact, whole } from "./DashboardShared";
import styles from "./TransactionsDashboard.module.css";

const DAY = 86400000;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LEVEL_CLASS = [styles.lv0, styles.lv1, styles.lv2, styles.lv3, styles.lv4];
// How far back the squares go; the data holds up to a year.
const RANGES: Array<{ days: number; label: string; cell: number }> = [
  { days: 91, label: "3 months", cell: 40 },
  { days: 182, label: "6 months", cell: 34 },
  { days: 371, label: "1 year", cell: 26 },
];

const stamp = (label: string): number => Date.parse(`${label}T00:00:00Z`);
const labelOf = (time: number): string => new Date(time).toISOString().slice(0, 10);
const weekdayOf = (label: string): string => new Date(stamp(label)).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });

interface Cell {
  label: string;
  item: TransactionSummaryItem | null;
}

// A calendar of days (a square each, weeks as columns, weekdays as rows); the darker the square, the more went out that day. Pick a day to read its figures.
export default function DashboardHeatmap({ data }: { data: TransactionSummary }) {
  const byDay = useMemo(() => data.byDay ?? [], [data.byDay]);
  const [range, setRange] = useState(RANGES[1]);
  const model = useMemo(() => {
    const dated = byDay.filter((item) => Number.isFinite(stamp(item.label)));
    if (dated.length === 0) return null;
    const map = new Map(dated.map((item) => [item.label, item]));
    const end = Math.max(...dated.map((item) => stamp(item.label)));
    const start = end - (range.days - 1) * DAY;
    const pad = new Date(start).getUTCDay();
    const cells: Cell[] = Array.from({ length: range.days }, (_, index) => {
      const label = labelOf(start + index * DAY);
      return { label, item: map.get(label) ?? null };
    });
    const shown = cells.map((cell) => cell.item).filter((item): item is TransactionSummaryItem => item !== null);
    const amounts = shown.map((item) => item.outgoing).filter((amount) => amount > 0).sort((a, b) => a - b);
    const at = (share: number) => amounts[Math.min(amounts.length - 1, Math.floor(amounts.length * share))] ?? 0;
    const cuts = [at(0.5), at(0.8), at(0.95)];
    const level = (amount: number) => (amount <= 0 ? 0 : amount <= cuts[0] ? 1 : amount <= cuts[1] ? 2 : amount <= cuts[2] ? 3 : 4);
    const weeks = Math.ceil((pad + range.days) / 7);
    const months: Array<{ week: number; name: string }> = [];
    let previous = -1;
    for (let week = 0; week < weeks; week += 1) {
      const first = new Date(start + Math.max(week * 7 - pad, 0) * DAY);
      if (first.getUTCMonth() !== previous) {
        months.push({ week, name: MONTH_NAMES[first.getUTCMonth()] ?? "" });
        previous = first.getUTCMonth();
      }
    }
    const biggest = [...shown].sort((a, b) => b.outgoing - a.outgoing).slice(0, 5);
    const total = shown.reduce((sum, item) => sum + item.outgoing, 0);
    return { cells, pad, weeks, months, level, biggest, total, busy: shown.filter((item) => item.outgoing > 0).length };
  }, [byDay, range]);

  const [picked, setPicked] = useState("");
  if (!model) return <p className={styles.empty}>No daily figures for these filters.</p>;
  const day = model.cells.some((cell) => cell.label === picked) ? picked : model.biggest[0]?.label || "";
  const chosen = model.cells.find((cell) => cell.label === day)?.item ?? null;

  return (
    <section className={styles.block} aria-label="Spending heatmap">
      <div className={styles.blockHead}>
        <h4 className={styles.blockTitle}>Money out, day by day</h4>
        <span className={styles.blockTotal}>{whole(model.total)} over {model.busy} days</span>
      </div>
      <p className={styles.heatHelp}>Each square is one day. The darker it is, the more money went out. Tap a square to see that day.</p>
      <div className={styles.tabs} role="group" aria-label="How far back">
        {RANGES.map((item) => (
          <button key={item.days} type="button" aria-pressed={range.days === item.days} className={`${styles.tab} ${range.days === item.days ? styles.tabOn : ""}`} onClick={() => setRange(item)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className={styles.heatGrid}>
        <div className={`${styles.heatCard} ${styles.heatLeft}`}>
          <div className={styles.heatBoard} style={{ gridTemplateColumns: `30px repeat(${model.weeks}, minmax(0, ${range.cell}px))` }} role="group" aria-label="Days, darker is more money out">
            {model.months.map((month) => (
              <span key={`${month.week}-${month.name}`} className={styles.heatMonth} style={{ gridRow: 1, gridColumn: `${month.week + 2} / span 3` }} aria-hidden="true">{month.name}</span>
            ))}
            {[1, 3, 5].map((weekday) => (
              <span key={weekday} className={styles.heatWeekday} style={{ gridRow: weekday + 2, gridColumn: 1 }} aria-hidden="true">{WEEKDAYS[weekday]}</span>
            ))}
            {model.cells.map((cell, index) => {
              const place = model.pad + index;
              const out = cell.item ? `${formatMoney(cell.item.outgoing)} out` : "no transactions";
              return (
                <button
                  key={cell.label}
                  type="button"
                  tabIndex={-1}
                  style={{ gridRow: (place % 7) + 2, gridColumn: Math.floor(place / 7) + 2 }}
                  className={`${styles.heatCell} ${LEVEL_CLASS[model.level(cell.item?.outgoing ?? 0)]} ${cell.label === day ? styles.heatOn : ""}`}
                  aria-label={`${formatDay(cell.label)}: ${out}`}
                  title={`${formatDay(cell.label)}: ${out}`}
                  onClick={() => setPicked(cell.label)}
                />
              );
            })}
          </div>
          <div className={styles.heatScale} aria-hidden="true">
            Less
            {LEVEL_CLASS.map((name, index) => (
              <i key={index} className={`${styles.heatSwatch} ${name}`} />
            ))}
            More
          </div>
        </div>
        <div className={`${styles.heatCard} ${styles.heatSide}`}>
          <div className={styles.heatPick} aria-live="polite">
            <small>{weekdayOf(day)}, {formatDay(day)}</small>
            {chosen ? (
              <>
                <b>{formatMoney(chosen.outgoing)} out</b>
                <small>{chosen.incoming > 0 ? `${formatMoney(chosen.incoming)} in · ` : ""}{chosen.count} {chosen.count === 1 ? "transaction" : "transactions"}</small>
              </>
            ) : (
              <b className={styles.muted}>Nothing went out</b>
            )}
          </div>
          <div>
            <h4 className={styles.blockTitle}>Biggest days</h4>
          <ul className={styles.heatDays}>
            {model.biggest.map((item) => (
              <li key={item.label}>
                <button type="button" className={item.label === day ? styles.heatDayOn : undefined} onClick={() => setPicked(item.label)} title={formatMoney(item.outgoing)}>
                  <span>{formatDay(item.label)} <small>{weekdayOf(item.label).slice(0, 3)}</small></span>
                  <b>{compact(item.outgoing)}</b>
                </button>
              </li>
            ))}
          </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
