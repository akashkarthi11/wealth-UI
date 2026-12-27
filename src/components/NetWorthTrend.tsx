"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatDay, isMoneyMasked } from "@/lib/format";
import { DEFAULT_RANGE, withToday } from "@/lib/netWorth";
import type { AccountTotals, NetWorthHistory } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { compact, whole } from "./DashboardShared";
import styles from "./NetWorthTrend.module.css";

const RANGES: Array<[string, string]> = [["1M", "1M"], ["3M", "3M"], ["6M", "6M"], ["1Y", "1Y"], ["All", "ALL"]];
// The left gutter holds the amounts of the three guide lines.
const PAD = { top: 16, right: 10, bottom: 26, left: 52 };

type Part = "netWorth" | "investment";
const PART_LABEL: Record<Part, string> = { netWorth: "Net worth", investment: "Investments in your net worth" };

// A figure of the net worth, how it moved over the range picked, and the line day by day: the net worth on the Overview, its investments part on Investments.
// The saved days come from the BSS; today's point is the live total, so the line ends at the figure above it. The figure shows at once; the line joins when the history arrives.
export default function NetWorthTrend({ totals, part = "netWorth" }: { totals: AccountTotals; part?: Part }) {
  const [range, setRange] = useState(DEFAULT_RANGE);
  const [pointer, setPointer] = useState<number | null>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  // Drawn at the size the card gives it: as wide as the card, and taller when the card beside it is.
  const [W, setW] = useState(640);
  const [H, setH] = useState(200);
  const history = useApi<NetWorthHistory>(ENDPOINTS.accounts.netWorthHistory, { range });

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      setW(Math.max(260, Math.round(box.width)));
      setH(Math.max(200, Math.round(box.height)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [history.data]);

  const saved = history.data ? withToday(history.data, totals) : [];
  // A rebuilt day holds no holdings, so the investments line leaves it out.
  const points = part === "investment" ? saved.filter((p) => p.source !== "backfill") : saved;
  const label = PART_LABEL[part];
  const drawn = points.length >= 2;
  const masked = isMoneyMasked();
  const values = points.map((p) => p[part]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // A little air above and below, so the line does not ride the frame.
  const air = (hi - lo || Math.abs(hi) || 1) * 0.12;
  const floor = lo - air;
  const span = hi + air - floor;
  const last = points.length - 1;
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / Math.max(last, 1);
  const y = (v: number) => PAD.top + (1 - (v - floor) / span) * (H - PAD.top - PAD.bottom);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = drawn ? `${line}L${x(last).toFixed(1)},${H - PAD.bottom}L${x(0).toFixed(1)},${H - PAD.bottom}Z` : "";
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (masked) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    const step = (W - PAD.left - PAD.right) / Math.max(last, 1);
    setPointer(Math.min(last, Math.max(0, Math.round((at - PAD.left) / step))));
  };
  const at = masked ? last : Math.min(pointer ?? last, last);
  const first = points[0];
  const change = drawn ? points[last][part] - first[part] : 0;
  const percent = drawn && first[part] !== 0 ? (change / Math.abs(first[part])) * 100 : null;
  const backfilled = saved.some((p) => p.source === "backfill");
  const shown = points[at];
  const mid = Math.round(last / 2);
  const dateAt = (i: number): "start" | "middle" | "end" => (i === 0 ? "start" : i === last ? "end" : "middle");
  const up = change >= 0;
  const px = drawn ? x(at) : 0;
  const tipAnchor = px < PAD.left + 60 ? "start" : px > W - 70 ? "end" : "middle";
  const hovering = pointer != null && !masked;

  return (
    <section className={styles.card} aria-label={label}>
      <div className={styles.head}>
        <div className={styles.figure}>
          <p className={styles.label}>{label}</p>
          <p className={styles.total}>{whole(totals[part])}</p>
          {drawn ? (
            <p className={styles.move}>
              <span className={styles.chip} data-up={up}>{up ? "▲" : "▼"} {whole(Math.abs(change))}</span>
              <span>{percent != null ? `${up ? "Up" : "Down"} ${Math.abs(percent).toFixed(1)}% ` : ""}since {formatDay(first.date)}</span>
            </p>
          ) : null}
        </div>
        <div className={styles.ranges} role="group" aria-label={`${label} range`}>
          {RANGES.map(([label, value]) => (
            <button key={value} type="button" className={styles.range} aria-pressed={range === value} onClick={() => { setRange(value); setPointer(null); }}>{label}</button>
          ))}
        </div>
      </div>

      {drawn ? (
        <>
          <svg ref={chartRef} className={styles.chart} data-masked={masked} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={masked ? `${label} by day, hidden` : `${label} by day from ${formatDay(first.date)}: ${up ? "up" : "down"} ${whole(Math.abs(change))}`} onPointerDown={onMove} onPointerMove={onMove} onPointerLeave={() => setPointer(null)} onPointerCancel={() => setPointer(null)}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(lo + (hi - lo) * f)} y2={y(lo + (hi - lo) * f)} stroke="var(--line)" strokeWidth="1" />
                <text className={styles.axis} x={PAD.left - 8} y={y(lo + (hi - lo) * f) + 4} textAnchor="end">{compact(lo + (hi - lo) * f)}</text>
              </g>
            ))}
            <path d={area} fill="var(--green)" opacity="0.09" />
            <path d={line} fill="none" stroke="var(--green)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {hovering ? <line x1={px} x2={px} y1={PAD.top - 4} y2={H - PAD.bottom} stroke="var(--line-strong)" strokeWidth="1" /> : null}
            <circle cx={px} cy={y(values[at])} r={hovering ? 5.5 : 4} fill="var(--green)" stroke="var(--panel)" strokeWidth="2" />
            {[0, mid, last].filter((v, i, a) => a.indexOf(v) === i && (v !== mid || last > 2)).map((i) => (
              <text key={i} className={styles.axis} x={i === 0 ? PAD.left : i === last ? W - PAD.right : x(i)} y={H - 7} textAnchor={dateAt(i)}>{formatDay(points[i].date)}</text>
            ))}
            {hovering ? <text className={styles.tip} x={px} y={11} textAnchor={tipAnchor}>{formatDay(shown.date)}</text> : null}
          </svg>
          <dl className={styles.stats} aria-live="polite">
            <div className={styles.stat}><dt>{hovering ? formatDay(shown.date) : "Today"}</dt><dd>{whole(shown[part])}</dd></div>
            {part === "netWorth" ? (
              <>
                <div className={styles.stat}><dt>Cash</dt><dd>{whole(shown.casa)}</dd></div>
                <div className={styles.stat}><dt>Investments</dt><dd>{whole(shown.investment)}</dd></div>
                <div className={styles.stat}><dt>Owed</dt><dd>{whole(shown.liability)}</dd></div>
              </>
            ) : null}
          </dl>
          <p className={styles.hint}>
            Move over the line, or touch and slide, to read a day.
            {backfilled ? (part === "netWorth" ? " Earlier days are rebuilt from your account balances and do not include holdings." : " Days rebuilt from your account balances hold no holdings, so the line starts after them.") : ""}
          </p>
        </>
      ) : (
        <p className={styles.wait}>{history.loading ? "Loading the line…" : "The line appears once two days are saved."}</p>
      )}
    </section>
  );
}
