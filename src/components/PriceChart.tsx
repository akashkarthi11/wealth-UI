"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, maskFigure } from "@/lib/format";
import type { PriceChartData } from "@/lib/types";

import styles from "./PriceChart.module.css";
import StateMessage from "./StateMessage";

const DAY_MS = 86_400_000;
const RANGES = [
  { key: "1M", days: 31 },
  { key: "3M", days: 92 },
  { key: "6M", days: 183 },
  { key: "1Y", days: 366 },
  { key: "All", days: 0 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

const PAD = { top: 12, right: 54, bottom: 26, left: 6 };
const AXIS_NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const SHORT_DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const SHORT_DAY_YEAR = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

interface Point {
  t: number;
  v: number;
}

// Round tick values inside [min, max]: about `count` of them, on 1, 2 or 5 times a power of ten.
function ticks(min: number, max: number, count: number): number[] {
  const span = max - min || Math.abs(max) * 0.02 || 1;
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / magnitude;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * magnitude;
  const out: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) out.push(value);
  return out;
}

const signed = (amount: number) => `${amount >= 0 ? "+" : "−"}${formatMoney(Math.abs(amount))}`;
const percent = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}%`;

// The stored daily closes of one stock as a line chart: a range to pick (1M to All), the latest, the change over the range and its high and low; moving a finger or the pointer along the line reads
// the close of that day. Drawn here in SVG at the width it is given, so the text stays the same size on a phone.
export default function PriceChart({ symbol }: { symbol: string }) {
  const [data, setData] = useState<PriceChartData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeKey | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const gradient = useId();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const result = await apiPost<PriceChartData>(ENDPOINTS.investments.priceCloses, { symbol });
    if (result.ok && result.data) setData(result.data);
    else setError(result.error || "The closes could not be loaded.");
    setLoading(false);
  }, [symbol]);
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const watch = new ResizeObserver((entries) => setWidth(Math.floor(entries[0].contentRect.width)));
    watch.observe(node);
    setWidth(Math.floor(node.getBoundingClientRect().width));
    return () => watch.disconnect();
  }, [data]);

  const all: Point[] = useMemo(
    () =>
      (data?.closes ?? [])
        .map((item) => ({ t: Date.parse(item.day), v: Number(item.close) }))
        .filter((item) => Number.isFinite(item.t) && Number.isFinite(item.v))
        .sort((a, b) => a.t - b.t),
    [data],
  );

  if (loading && !data) return <StateMessage kind="loading" text="Loading the closes…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The closes could not be loaded."} onRetry={() => void load()} />;
  if (all.length < 2) return <StateMessage kind="empty" text={all.length === 0 ? "No daily closes are stored for this stock yet." : "Only one close is stored, so there is no line to draw yet."} />;

  const spanDays = (all[all.length - 1].t - all[0].t) / DAY_MS;
  const offered = RANGES.filter((item) => item.days === 0 || item.days < spanDays);
  const active: RangeKey = range && offered.some((item) => item.key === range) ? range : spanDays > 183 ? "6M" : "All";
  const days = RANGES.find((item) => item.key === active)?.days ?? 0;
  const last = all[all.length - 1];
  let points = days === 0 ? all : all.filter((item) => item.t >= last.t - days * DAY_MS);
  if (points.length < 2) points = all.slice(-2);

  const compact = width < 480;
  const height = compact ? 200 : 260;
  const innerW = Math.max(width - PAD.left - PAD.right, 10);
  const innerH = height - PAD.top - PAD.bottom;
  const first = points[0];
  const end = points[points.length - 1];
  const lows = Math.min(...points.map((item) => item.v));
  const highs = Math.max(...points.map((item) => item.v));
  const pad = (highs - lows || highs * 0.02 || 1) * 0.08;
  const yMin = lows - pad;
  const yMax = highs + pad;
  const x = (t: number) => PAD.left + ((t - first.t) / (end.t - first.t || 1)) * innerW;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const line = points.map((item, index) => `${index === 0 ? "M" : "L"}${x(item.t).toFixed(1)},${y(item.v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(end.t).toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${x(first.t).toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`;
  const up = end.v >= first.v;
  const colour = up ? "var(--green)" : "var(--danger)";
  const yTicks = ticks(yMin, yMax, compact ? 3 : 4);
  const longRange = (end.t - first.t) / DAY_MS > 366;
  const xTickCount = compact ? 3 : 5;
  const xTicks = Array.from({ length: xTickCount }, (_, index) => first.t + ((end.t - first.t) * index) / (xTickCount - 1));
  const dayLabel = (t: number) => (longRange ? SHORT_DAY_YEAR : SHORT_DAY).format(new Date(t));

  const change = end.v - first.v;
  const changePct = first.v === 0 ? 0 : (change / first.v) * 100;
  const shown = hover !== null && hover < points.length ? points[hover] : null;

  function move(event: ReactPointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const t = first.t + ((event.clientX - rect.left - PAD.left) / innerW) * (end.t - first.t);
    let best = 0;
    for (let index = 1; index < points.length; index += 1) {
      if (Math.abs(points[index].t - t) < Math.abs(points[best].t - t)) best = index;
    }
    setHover(best);
  }

  const summary = `${data.symbol} closes from ${formatDay(new Date(first.t).toISOString())} to ${formatDay(new Date(end.t).toISOString())}: from ${formatMoney(first.v)} to ${formatMoney(end.v)}, ${percent(changePct)}.`;

  return (
    <div className={styles.chart}>
      <div className={styles.top}>
        <div className={styles.pills} role="group" aria-label="Range">
          {offered.map((item) => (
            <button key={item.key} type="button" className={`${styles.pill} ${item.key === active ? styles.pillOn : ""}`} aria-pressed={item.key === active} onClick={() => { setRange(item.key); setHover(null); }}>
              {item.key}
            </button>
          ))}
        </div>
        <span className={styles.count}>{points.length.toLocaleString("en-IN")} closes</span>
      </div>
      <dl className={styles.stats}>
        <div><dt>Latest</dt><dd>{formatMoney(end.v)}</dd></div>
        <div><dt>Change</dt><dd className={up ? styles.up : styles.down}>{signed(change)} · {percent(changePct)}</dd></div>
        <div><dt>High</dt><dd>{formatMoney(highs)}</dd></div>
        <div><dt>Low</dt><dd>{formatMoney(lows)}</dd></div>
      </dl>
      <div className={styles.canvas} ref={box}>
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={summary} className={styles.svg} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colour} stopOpacity="0.28" />
                <stop offset="100%" stopColor={colour} stopOpacity="0" />
              </linearGradient>
            </defs>
            {yTicks.map((value) => (
              <g key={value}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y(value)} y2={y(value)} className={styles.grid} />
                <text x={PAD.left + innerW + 6} y={y(value) + 4} className={styles.axis}>{maskFigure(AXIS_NUMBER.format(value))}</text>
              </g>
            ))}
            {xTicks.map((t, index) => (
              <text key={t} x={x(t)} y={height - 6} className={styles.axis} textAnchor={index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"}>{dayLabel(t)}</text>
            ))}
            <path d={area} fill={`url(#${gradient})`} />
            <path d={line} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {shown ? (
              <g>
                <line x1={x(shown.t)} x2={x(shown.t)} y1={PAD.top} y2={PAD.top + innerH} className={styles.cross} />
                <circle cx={x(shown.t)} cy={y(shown.v)} r="4.5" fill={colour} stroke="var(--bg)" strokeWidth="2" />
              </g>
            ) : null}
          </svg>
        ) : null}
        {shown ? (
          <div className={styles.tip} style={{ left: Math.min(Math.max(x(shown.t), 70), Math.max(width - 70, 70)) }}>
            <b>{formatMoney(shown.v)}</b>
            <small>{formatDay(new Date(shown.t).toISOString())}</small>
            <small className={shown.v >= first.v ? styles.up : styles.down}>{percent(first.v === 0 ? 0 : ((shown.v - first.v) / first.v) * 100)} from the start of the range</small>
          </div>
        ) : null}
      </div>
    </div>
  );
}
