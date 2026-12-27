"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { ROUTES } from "@/lib/constants";
import { formatMoney, formatMonthShort } from "@/lib/format";
import type { InterestView, TransactionSummary } from "@/lib/types";

import { compact, whole } from "./DashboardShared";
import InterestByDay from "./InterestByDay";
import { lastMonths, perMonth } from "./OverviewMonth";
import styles from "./OverviewTrends.module.css";

const PERIODS: Array<[string, number]> = [["3M", 3], ["6M", 6], ["1Y", 12], ["All", 0]];
// The chart is drawn at the width it has and always this tall, so it stays the same height on a wide screen instead of growing with the width.
const START_W = 720;
const H = 230;
const PAD = { top: 14, right: 14, bottom: 30, left: 58 };
const INCOME = "var(--green)";
const SPEND = "var(--c2)";

// The months the chart shows: the last n ending with this month, or for "All" every month from the first one with a transaction.
function monthsOf(period: number, income: TransactionSummary | null, spending: TransactionSummary | null): string[] {
  if (period > 0) return lastMonths(period);
  const first = [...(income?.byMonth ?? []), ...(spending?.byMonth ?? [])].map((item) => item.label).sort()[0];
  if (!first) return lastMonths(12);
  const now = new Date();
  const span = (now.getFullYear() - Number(first.slice(0, 4))) * 12 + now.getMonth() + 1 - Number(first.slice(5, 7)) + 1;
  return lastMonths(Math.max(span, 2));
}

function Section({ eyebrow, title, hint }: { eyebrow: string; title: string; hint?: string }) {
  return (
    <div className={styles.head}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 className={styles.heading}>{title}</h2>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}

// Income against spending, one point a month; moving over the chart reads out that month.
function MoneyChart({ income, spending }: { income: TransactionSummary | null; spending: TransactionSummary | null }) {
  const [period, setPeriod] = useState(12);
  const [pointer, setPointer] = useState<number | null>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(START_W);
  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const measure = () => setW(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const months = monthsOf(period, income, spending);
  const inc = perMonth(income, months, "incoming");
  const exp = perMonth(spending, months, "outgoing");
  const max = Math.max(...inc, ...exp, 1);
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / Math.max(months.length - 1, 1);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const path = (values: number[]) => values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    const step = (W - PAD.left - PAD.right) / Math.max(months.length - 1, 1);
    setPointer(Math.min(months.length - 1, Math.max(0, Math.round((at - PAD.left) / step))));
  };
  const at = pointer ?? months.length - 1;
  // At most 7 month names along the bottom, always the first and the last.
  const every = Math.max(1, Math.ceil(months.length / 7));
  const dots = months.length <= 24;
  return (
    <>
      <div className={styles.periods} role="group" aria-label="Period">
        <span className={styles.periodLabel}>Period</span>
        {PERIODS.map(([label, value]) => (
          <button key={label} type="button" className={styles.period} aria-pressed={period === value} onClick={() => { setPeriod(value); setPointer(null); }}>{label}</button>
        ))}
      </div>
      <section className={styles.card}>
        <Section eyebrow="Money in & out" title="Income compared with spending" hint="Month by month · move over a point to see the amount" />
        <p className={styles.readout} aria-live="polite">
          <b>{formatMonthShort(months[at])}</b>
          <span><i style={{ background: INCOME }} />Money in {formatMoney(inc[at])}</span>
          <span><i style={{ background: SPEND }} />Spending {formatMoney(exp[at])}</span>
        </p>
        <svg ref={chartRef} className={styles.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Income and spending by month" onPointerMove={onMove} onPointerLeave={() => setPointer(null)}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeWidth="1" strokeDasharray="4 5" />
              <text x={PAD.left - 8} y={y(max * f) + 4} fill="var(--muted)" fontSize="11" textAnchor="end">{compact(max * f)}</text>
            </g>
          ))}
          <path d={path(exp)} fill="none" stroke={SPEND} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <path d={path(inc)} fill="none" stroke={INCOME} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {dots ? months.map((month, i) => (
            <g key={month}>
              <circle cx={x(i)} cy={y(exp[i])} r={i === pointer ? 5 : 3.2} fill={SPEND} />
              <circle cx={x(i)} cy={y(inc[i])} r={i === pointer ? 5 : 3.2} fill={INCOME} />
            </g>
          )) : null}
          {pointer != null ? <line x1={x(pointer)} x2={x(pointer)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--line-strong)" strokeWidth="1" strokeDasharray="3 4" /> : null}
          {months.map((month, i) => (i % every === 0 || i === months.length - 1 ? (
            <text key={month} x={x(i)} y={H - 8} fill="var(--muted)" fontSize="11" textAnchor={i === 0 ? "start" : i === months.length - 1 ? "end" : "middle"}>{formatMonthShort(month)}</text>
          ) : null))}
        </svg>
      </section>
    </>
  );
}

// The lower half of the Overview, as the old app had it: where the money goes, income against spending, interest by day and past trends.
export default function OverviewTrends({ income, spending, interest }: {
  income: TransactionSummary | null;
  spending: TransactionSummary | null;
  interest: InterestView | null;
}) {
  const days = new Date().getDate();
  const spentMonth = perMonth(spending, lastMonths(1), "outgoing")[0];
  const spendMonths = (spending?.byMonth ?? []).filter((item) => item.outgoing > 0);
  const average = spendMonths.length > 0 ? spendMonths.reduce((sum, item) => sum + item.outgoing, 0) / spendMonths.length : 0;
  const years = new Map<string, number[]>();
  spendMonths.forEach((item) => years.set(item.label.slice(0, 4), [...(years.get(item.label.slice(0, 4)) ?? []), item.outgoing]));
  const yearly = [...years.entries()].sort().map(([year, values]) => ({ year, average: values.reduce((sum, v) => sum + v, 0) / values.length, months: values.length }));
  const peak = Math.max(...yearly.map((row) => row.average), 1);

  return (
    <>
      {spending ? (
        <>
          <Section eyebrow="Spending" title="Where your money goes" hint="Open a card to see the transactions behind the number" />
          <div className={styles.insights}>
            <Link href={ROUTES.transactions} className={styles.insight}>
              <i aria-hidden="true">◷</i>
              <span>
                <small>Average per day · this month</small>
                <b>{formatMoney(spentMonth / days)}</b>
                <em>{formatMoney(spentMonth)} spent across {days} {days === 1 ? "day" : "days"}</em>
              </span>
              <u aria-hidden="true">›</u>
            </Link>
            <Link href={ROUTES.transactions} className={styles.insight}>
              <i aria-hidden="true">▥</i>
              <span>
                <small>Average per month</small>
                <b>{formatMoney(average)}</b>
                <em>{spendMonths.length} {spendMonths.length === 1 ? "month" : "months"} with recorded spending</em>
              </span>
              <u aria-hidden="true">›</u>
            </Link>
          </div>
        </>
      ) : null}

      {income || spending ? <MoneyChart income={income} spending={spending} /> : null}

      {interest && interest.days.length > 0 ? (
        <div className={styles.interest}>
          <InterestByDay view={interest} compact />
          <Link href={ROUTES.interest} className={styles.more}>Interest details →</Link>
        </div>
      ) : null}

      {yearly.length > 0 ? (
        <details className={styles.history}>
          <summary>
            <span><b>Explore past trends</b><small>See how your spending has changed</small></span>
            <i aria-hidden="true">＋</i>
          </summary>
          <div className={styles.historyBody}>
            <h3>Average monthly spending each year</h3>
            <p>Expenses only · months with recorded spending</p>
            <ul className={styles.years}>
              {yearly.map((row) => (
                <li key={row.year}>
                  <span>{row.year}</span>
                  <span className={styles.yearBar}><em style={{ width: `${Math.max((row.average / peak) * 100, 2)}%` }} /></span>
                  <b>{whole(Math.round(row.average))} / month</b>
                  <small>{row.months} {row.months === 1 ? "month" : "months"}</small>
                </li>
              ))}
            </ul>
          </div>
        </details>
      ) : null}
    </>
  );
}
