"use client";

import { useMemo, useState, type PointerEvent as ReactPointerEvent } from "react";

import { formatDay, formatMoney } from "@/lib/format";
import type { InterestView } from "@/lib/types";

import styles from "./InterestByDay.module.css";
import StatRow from "./StatRow";

const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--danger)", "var(--text)", "var(--muted)"];
const FD_KEY = "fd";
const CHART_DAYS = 31;
const PAGE = 10;
const W = 640;
const H = 190;
const PAD = { top: 10, right: 8, bottom: 8, left: 8 };
const SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const round2 = (value: number) => Math.round(value * 100) / 100;

interface Day {
  date: string;
  v: Record<string, number>;
  mtd: Record<string, number>;
}

// Interest by day: the month so far, the latest day, the average and a projection, each source as a row that shows or hides its line, a line chart of the last month and the daily list with running totals.
// All of it from the ledger the nightly job writes; a day with nothing worked out is a gap, never a zero.
export default function InterestByDay({ view, compact = false }: { view: InterestView; compact?: boolean }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [pointer, setPointer] = useState<number | null>(null);

  const model = useMemo(() => {
    const byAccount = new Map(view.sources.map((s) => [s.accountId, s]));
    const keyOf = (accountId: string) => (byAccount.get(accountId)?.kind === "fd" ? FD_KEY : accountId);
    const nameOf = (key: string) => (key === FD_KEY ? "Fixed deposits" : byAccount.get(key)?.accountName ?? "Account");
    const rateOf = (key: string) => {
      const rates = view.sources.filter((s) => keyOf(s.accountId) === key && s.ratePercent != null).map((s) => s.ratePercent as number);
      if (!rates.length) return "rate not recorded";
      const lo = Math.min(...rates);
      const hi = Math.max(...rates);
      return lo === hi ? `${lo}% p.a.` : `${lo}–${hi}% p.a.`;
    };
    const byDate = new Map<string, Record<string, number>>();
    const keys = new Set<string>();
    for (const d of view.days) {
      const key = keyOf(d.accountId);
      keys.add(key);
      const row = byDate.get(d.day) ?? {};
      row[key] = (row[key] ?? 0) + d.amount;
      byDate.set(d.day, row);
    }
    const order = [...keys].sort((a, b) => (a === FD_KEY ? 1 : b === FD_KEY ? -1 : nameOf(a).localeCompare(nameOf(b))));
    const dates = [...byDate.keys()].sort();
    const running: Record<string, number> = {};
    let runMonth = "";
    const days: Day[] = dates.map((date) => {
      if (date.slice(0, 7) !== runMonth) {
        runMonth = date.slice(0, 7);
        for (const k of Object.keys(running)) delete running[k];
      }
      const v = byDate.get(date) ?? {};
      for (const k of order) if (v[k] != null) running[k] = (running[k] ?? 0) + v[k];
      return { date, v, mtd: { ...running } };
    });
    const monthTotal = (key: string) => round2(days.filter((d) => d.date.startsWith(view.month)).reduce((sum, d) => sum + (d.v[key] ?? 0), 0));
    return { order, days, nameOf, rateOf, monthTotal };
  }, [view]);

  const { order, days, nameOf, rateOf, monthTotal } = model;
  if (days.length === 0) {
    return (
      <div className={styles.empty}>
        <b>No daily interest data yet</b>
        <p>Daily points appear after the nightly job has worked out interest for an account you set up.</p>
      </div>
    );
  }
  const color = (key: string) => COLORS[order.indexOf(key) % COLORS.length] ?? "var(--muted)";
  const shown = order.filter((k) => !hidden.includes(k));
  const dayTotal = (d: Day) => Object.values(d.v).reduce((sum, v) => sum + v, 0);
  const totals = order.map((k) => monthTotal(k));
  const total = round2(totals.reduce((sum, v) => sum + v, 0));
  const latest = days[days.length - 1];
  const recent = days.slice(-7);
  const average = recent.reduce((sum, d) => sum + dayTotal(d), 0) / recent.length;
  const monthDays = new Date(Number(view.month.slice(0, 4)), Number(view.month.slice(5, 7)), 0).getDate();
  const covered = latest.date.startsWith(view.month) ? Number(latest.date.slice(8, 10)) : 0;
  const projected = round2(total + average * Math.max(0, monthDays - covered));

  // The chart: the last month of days, one line per shown source, drawn where the source has a value.
  const visible = days.slice(-CHART_DAYS);
  const max = Math.max(0.01, ...visible.flatMap((d) => shown.map((k) => d.v[k] ?? 0)));
  const x = (i: number) => PAD.left + (visible.length === 1 ? (W - PAD.left - PAD.right) / 2 : (i * (W - PAD.left - PAD.right)) / (visible.length - 1));
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const path = (key: string) => {
    let d = "";
    let open = false;
    visible.forEach((day, i) => {
      const v = day.v[key];
      if (v == null) {
        open = false;
        return;
      }
      d += `${open ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      open = true;
    });
    return d;
  };
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    const step = visible.length === 1 ? 1 : (W - PAD.left - PAD.right) / (visible.length - 1);
    setPointer(Math.min(visible.length - 1, Math.max(0, Math.round((at - PAD.left) / step))));
  };
  const point = pointer != null ? visible[pointer] : latest;

  const list = [...days].reverse();
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, pages - 1);
  const rows = list.slice(at * PAGE, at * PAGE + PAGE);
  const monthName = MONTH.format(utc(`${view.month}-01`));

  return (
    <>
    {compact ? null : (
      <StatRow items={[
        { label: `Worked out in ${monthName}`, value: formatMoney(total), sub: `${order.length} source${order.length === 1 ? "" : "s"}, to date`, tone: "pos" },
        { label: "Latest day", value: formatMoney(dayTotal(latest)), sub: SHORT.format(utc(latest.date)) },
        { label: "Daily average", value: formatMoney(average), sub: `Last ${recent.length} day${recent.length === 1 ? "" : "s"}` },
        { label: `${monthName} projected`, value: formatMoney(projected), sub: "At this pace" },
      ]} />
    )}
    <section className={styles.card}>
      <div className={styles.head}>
        <div>
          <h3>Interest by day</h3>
          <p>{compact ? `${monthName} to date · ${order.length} source${order.length === 1 ? "" : "s"}` : "Tap a source to show or hide its line."}</p>
        </div>
        {compact ? <div className={styles.total}><strong>{formatMoney(total)}</strong><small>worked out this month</small></div> : null}
      </div>
      {compact ? null : (
      <div className={styles.sources} role="group" aria-label="Interest sources — tap to show or hide on the chart">
        {order.map((k, i) => {
          const share = total > 0 ? Math.max(0, (totals[i] / total) * 100) : 0;
          const off = hidden.includes(k);
          return (
            <button key={k} type="button" className={off ? `${styles.src} ${styles.off}` : styles.src} aria-pressed={!off} onClick={() => setHidden((now) => (now.includes(k) ? now.filter((h) => h !== k) : [...now, k]))}>
              <i style={{ background: color(k) }} />
              <span className={styles.srcName}><b>{nameOf(k)}</b><small>{rateOf(k)}</small></span>
              <span className={styles.srcAmt}><b>{formatMoney(totals[i])}</b><small>{share >= 0.1 ? `${share.toFixed(share >= 10 ? 0 : 1)}%` : "<0.1%"}</small></span>
              <span className={styles.bar}><em style={{ width: `${share.toFixed(1)}%`, background: color(k) }} /></span>
            </button>
          );
        })}
      </div>
      )}
      <div className={styles.chart}>
        <p className={styles.readout} aria-live="polite">
          {SHORT.format(utc(point.date))}
          {shown.map((k) => ` · ${nameOf(k)} ${point.v[k] != null ? formatMoney(point.v[k]) : "—"}`).join("")}
        </p>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily interest earned, last month" onPointerMove={onMove} onPointerLeave={() => setPointer(null)} preserveAspectRatio="none">
          {[0, 0.5, 1].map((f) => (
            <line key={f} x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeWidth="1" />
          ))}
          {shown.map((k) => (
            <path key={k} d={path(k)} fill="none" stroke={color(k)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {pointer != null ? <line x1={x(pointer)} x2={x(pointer)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--line-strong)" strokeWidth="1" /> : null}
          {pointer != null ? shown.map((k) => (visible[pointer].v[k] != null ? <circle key={k} cx={x(pointer)} cy={y(visible[pointer].v[k])} r="3.5" fill={color(k)} /> : null)) : null}
        </svg>
        <p className={styles.axis}><span>{SHORT.format(utc(visible[0].date))}</span><span>Top line {formatMoney(max)}</span><span>{SHORT.format(utc(visible[visible.length - 1].date))}</span></p>
      </div>
      <details className={styles.how}>
        <summary>How this is calculated</summary>
        <p>
          Every account you set up is listed here. Each day: the latest balance you recorded × the rate per year ÷ 365 (366 in a leap year). An account paid monthly or later earns every day here and is paid at the end of
          each period. Days with no value are gaps, never zero. The projection adds the last 7 days&apos; average for each remaining day of the month.
        </p>
      </details>
      {compact ? null : (
      <details className={styles.daily}>
        <summary className={styles.dailyHead}>
          <div>
            <h3>Interest earned each day</h3>
            <p>Latest dates first · every interest account · running totals</p>
          </div>
          <span className={styles.count}>{list.length} days</span>
        </summary>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col" className={styles.num}>Day total</th>
                <th scope="col" className={styles.num}>Month to date</th>
                {order.map((k) => (
                  <th key={k} scope="col" className={styles.num}><span className={styles.dot} style={{ background: color(k) }} />{nameOf(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.date}>
                  <th scope="row"><b>{SHORT.format(utc(d.date))}</b><span>{WEEKDAY.format(utc(d.date))}</span></th>
                  <td className={`${styles.num} ${styles.strong}`}>{Object.keys(d.v).length > 0 ? formatMoney(dayTotal(d)) : "—"}</td>
                  <td className={`${styles.num} ${styles.muted}`}>{formatMoney(Object.values(d.mtd).reduce((sum, v) => sum + v, 0))}</td>
                  {order.map((k) => (
                    <td key={k} className={d.v[k] != null ? styles.num : `${styles.num} ${styles.none}`} title={d.v[k] != null ? `${nameOf(k)} · month to date ${formatMoney(d.mtd[k] ?? 0)}` : "Not recorded"}>{d.v[k] != null ? formatMoney(d.v[k]) : "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.length > PAGE ? (
          <nav className={styles.pager} aria-label="Pages">
            <button type="button" onClick={() => setPage(at - 1)} disabled={at === 0}>‹ Newer</button>
            <span>{at * PAGE + 1}–{Math.min(list.length, at * PAGE + PAGE)} of {list.length} · page {at + 1} of {pages}</span>
            <button type="button" onClick={() => setPage(at + 1)} disabled={at >= pages - 1}>Older ›</button>
          </nav>
        ) : null}
        <p className={styles.note}>— means not recorded, never zero. Dates before {formatDay(days[0].date)} are not shown.</p>
      </details>
      )}
    </section>
    </>
  );
}
