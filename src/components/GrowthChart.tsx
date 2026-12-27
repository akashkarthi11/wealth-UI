"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

import styles from "./GrowthChart.module.css";

export interface GrowthPoint {
  // Start of the day, UTC.
  at: number;
  // The total at the end of the day, and what the day added to it.
  total: number;
  added: number;
  // Videos or posts that came out that day.
  items: number;
}

const NUMBER = new Intl.NumberFormat("en-IN");
const DAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const many = (count: number, one: string): string => `${NUMBER.format(count)} ${one}${count === 1 ? "" : "s"}`;

// The next round number at or over the value: 31 gives 40, 1,912 gives 2,000.
function roundTop(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 8, 10].map((step) => step * power).find((step) => step >= value) ?? value;
}

// A total that grows day by day, as one line. Touch, hover or the arrow keys read a day; dots under it mark days when something new came out.
export default function GrowthChart({ points, fromZero, unit, item, color }: { points: GrowthPoint[]; fromZero: boolean; unit: string; item: string; color: string }) {
  const last = points.length - 1;
  // Null = nothing touched: the newest day, also after new numbers arrive.
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? last, last);
  const low = fromZero ? 0 : points[0].total;
  const high = fromZero ? roundTop(points[last].total) : points[last].total;
  const x = (point: GrowthPoint) => ((point.at - points[0].at) / (points[last].at - points[0].at || 1)) * 100;
  const y = (point: GrowthPoint) => 100 - ((point.total - low) / (high - low || 1)) * 100;
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(point).toFixed(2)} ${y(point).toFixed(2)}`).join("");
  const now = points[at];
  const said = [`${NUMBER.format(now.total)} by ${DAY.format(now.at)}`, now.added > 0 ? `${NUMBER.format(now.added)} that day` : "", now.items > 0 ? many(now.items, `new ${item}`) : ""].filter(Boolean).join(" · ");
  const middle = points.length > 8 ? new Date((points[0].at + points[last].at) / 2) : null;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = ((event.clientX - box.left) / box.width) * 100;
    setPicked(points.reduce((best, one, index) => (Math.abs(x(one) - share) < Math.abs(x(points[best]) - share) ? index : best), 0));
  };
  const key = (event: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setPicked(Math.max(0, Math.min(last, to)));
  };

  return (
    <div className={styles.chart} style={{ "--tone": color } as React.CSSProperties}>
      <p className={styles.read}>{said}</p>
      <div className={styles.plot} role="slider" tabIndex={0} aria-label={`Total ${unit}s by day`} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={said}
        onPointerMove={point} onPointerDown={point} onPointerLeave={(event) => { if (event.pointerType === "mouse") setPicked(null); }} onKeyDown={key}>
        <span className={styles.grid} style={{ bottom: "100%" }}><em>{high > low || fromZero ? NUMBER.format(high) : ""}</em></span>
        {fromZero ? <span className={styles.grid} style={{ bottom: "50%" }}><em>{NUMBER.format(high / 2)}</em></span> : <span className={styles.grid} style={{ bottom: 0 }}><em>{NUMBER.format(low)}</em></span>}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={`${line}L100 100L0 100Z`} fill={color} fillOpacity={0.14} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== last ? <i className={styles.guide} style={{ left: `${x(now)}%` }} /> : null}
        <i className={styles.dot} style={{ left: `${x(now)}%`, top: `${y(now)}%` }} />
      </div>
      <div className={styles.marks} aria-hidden="true">{points.map((one) => (one.items > 0 ? <i key={one.at} style={{ left: `${x(one)}%` }} /> : null))}</div>
      <div className={styles.axis}><span>{SHORT.format(points[0].at)}</span>{middle ? <span>{SHORT.format(middle)}</span> : null}<span>{SHORT.format(points[last].at)}</span></div>
      <p className={styles.key}><i /> a day with a new {item}</p>
    </div>
  );
}
