"use client";

import { useState } from "react";

import { formatStamp } from "@/lib/format";
import type { ChannelCount, ChannelReport } from "@/lib/types";

import styles from "./ChannelReport.module.css";
import Facts, { type Fact } from "./Facts";
import GrowthChart, { type GrowthPoint } from "./GrowthChart";
import kit from "./Kit.module.css";
import Panel from "./Panel";

const DAY_MS = 86_400_000;
const WEEK = 7;
const NUMBER = new Intl.NumberFormat("en-IN");
const plain = (count: number): string => NUMBER.format(count);
const many = (count: number, one: string): string => `${plain(count)} ${one}${count === 1 ? "" : "s"}`;
const startOf = (day: string): number => new Date(`${day}T00:00:00Z`).getTime();

const TEXT = {
  youtube: { title: "YouTube", unit: "view", item: "video", color: "var(--c1)", late: "YouTube has not answered since then. These are the last counts we saved." },
  blog: { title: "Blog", unit: "page view", item: "post", color: "var(--c2)", late: "The laptop has not sent new numbers since then. It sends them once a day while it is on." },
} as const;

const RANGES = [{ days: WEEK, label: "7 days" }, { days: 30, label: "30 days" }, { days: null, label: "From the start" }] as const;
type Range = (typeof RANGES)[number]["days"];

// The total after each counted day, from the day before the first one.
function growth(report: ChannelReport): GrowthPoint[] {
  const added = report.days.reduce((sum, day) => sum + day.count, 0);
  let total = Math.max(0, report.views - added);
  const points: GrowthPoint[] = [{ at: startOf(report.days[0].label) - DAY_MS, total, added: 0, items: 0 }];
  for (const day of report.days) {
    total += day.count;
    points.push({ at: startOf(day.label), total, added: day.count, items: day.items ?? 0 });
  }
  return points;
}

// The points of the last days, with the one they started from.
function inRange(points: GrowthPoint[], days: Range): GrowthPoint[] {
  if (days === null) return points;
  const from = points[points.length - 1].at - days * DAY_MS;
  return points.slice(Math.max(0, points.findLastIndex((point) => point.at <= from)));
}

// The last seven counted days against the seven before; nothing until there are two whole weeks.
function Change({ points }: { points: GrowthPoint[] }) {
  const last = points[points.length - 1].at;
  if (last - points[0].at < 2 * WEEK * DAY_MS) return null;
  const between = (from: number, to: number) => points.reduce((sum, point) => (point.at > last - from * DAY_MS && point.at <= last - to * DAY_MS ? sum + point.added : sum), 0);
  const now = between(WEEK, 0);
  const more = now - between(2 * WEEK, WEEK);
  return (
    <p className={`${styles.change} ${kit.tone}`} data-tone={more > 0 ? "pos" : more < 0 ? "neg" : undefined}>
      {more > 0 ? "▲ " : more < 0 ? "▼ " : ""}{plain(now)} in the last 7 days, {more === 0 ? "the same as" : `${plain(Math.abs(more))} ${more > 0 ? "more" : "fewer"} than`} the 7 days before
    </p>
  );
}

function figures(report: ChannelReport): Fact[] {
  const count = (value: number | null | undefined) => (value == null ? "–" : plain(value));
  return report.source === "youtube"
    ? [{ label: "Likes", value: count(report.likes), sub: "all time" }, { label: "Comments", value: count(report.comments), sub: "all time" }, { label: "Subscribers", value: count(report.subscribers), sub: many(report.items, "public video") }]
    : [{ label: "Clicks from Google", value: count(report.googleClicks), sub: "all time" }, { label: "Shown on Google", value: count(report.googleShown), sub: "times" }, { label: "Posts", value: plain(report.items), sub: "online" }];
}

function Growth({ report, range }: { report: ChannelReport; range: Range }) {
  const text = TEXT[report.source];
  const points = report.days.length > 0 ? growth(report) : [];
  return (
    <Panel title={text.title} hint={`Counted ${formatStamp(report.countedAt)}`}>
      {report.late ? <p className={styles.late} role="status">{text.late}</p> : null}
      <p className={styles.big}><strong>{plain(report.views)}</strong> {report.views === 1 ? text.unit : `${text.unit}s`} so far</p>
      {points.length > 0 ? (
        <>
          <Change points={points} />
          <GrowthChart key={range ?? "all"} points={inRange(points, range)} fromZero={range === null} unit={text.unit} item={text.item} color={text.color} />
        </>
      ) : <p className={styles.soon}>The growth shows here after the second day of counts.</p>}
      <div className={styles.facts}><Facts items={figures(report)} wrap /></div>
    </Panel>
  );
}

function List({ title, lines, unit }: { title: string; lines: ChannelCount[]; unit: string }) {
  if (lines.length === 0) return null;
  const top = Math.max(...lines.map((line) => line.count), 1);
  return (
    <div>
      <h3>{title}</h3>
      <ul>{lines.map((line) => <li key={line.label}><span>{line.label}</span><span>{many(line.count, unit)}</span><i style={{ width: `${(line.count / top) * 100}%` }} /></li>)}</ul>
    </div>
  );
}

// The whole YouTube channel and the whole blog, each as one growing line: never one line per video.
export default function ChannelReports({ reports }: { reports: ChannelReport[] }) {
  const [range, setRange] = useState<Range>(null);
  if (reports.length === 0) return null;
  const youtube = reports.find((report) => report.source === "youtube");
  const blog = reports.find((report) => report.source === "blog");
  const lists = [youtube?.searches, blog?.searches, youtube?.origins].some((lines) => (lines?.length ?? 0) > 0);
  const waiting = [youtube && youtube.searches.length === 0 ? "YouTube gives its searches after two to three days." : "", blog?.googleShown === 0 ? "Google has not shown the blog yet." : ""].filter(Boolean).join(" ");
  return (
    <>
      {reports.some((report) => report.days.length > WEEK) ? (
        <div className={kit.pills} role="group" aria-label="Days to show">
          {RANGES.map((one) => <button key={one.label} type="button" className={kit.pill} aria-pressed={range === one.days} onClick={() => setRange(one.days)}>{one.label}</button>)}
        </div>
      ) : null}
      <div className={styles.cards}>{reports.map((report) => <Growth key={report.source} report={report} range={range} />)}</div>
      {lists || waiting ? (
        <Panel title="What people searched">
          {lists ? (
            <div className={styles.lists}>
              <List title="On YouTube" lines={youtube?.searches ?? []} unit="view" />
              <List title="On Google, to the blog" lines={blog?.searches ?? []} unit="click" />
              <List title="Where YouTube viewers came from" lines={youtube?.origins ?? []} unit="view" />
            </div>
          ) : null}
          {waiting ? <p className={styles.waiting}>{waiting}</p> : null}
        </Panel>
      ) : null}
    </>
  );
}
