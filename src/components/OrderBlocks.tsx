"use client";

import { type FormEvent, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { OrderBlockBoard, OrderBlockBoardRow, OrderBlockResult, OrderBlockZone } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";
import { useBackClose } from "@/lib/useBackClose";

import Button from "./Button";
import Chip from "./Chip";
import Facts from "./Facts";
import { ChevronIcon } from "./icons";
import kit from "./Kit.module.css";
import { Ring } from "./Meter";
import Mono from "./Mono";
import { AI_WORD, AiChip, BIAS_WORD, blockPrice, blockRange, SignalChip, STATE_WORD } from "./OrderBlockParts";
import styles from "./OrderBlocks.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Seg from "./Seg";
import Stack from "./Stack";
import StateMessage from "./StateMessage";

type Interval = "ONE_DAY" | "ONE_WEEK" | "ONE_MONTH" | "FIFTEEN_MINUTE";
type Show = "all" | "bullish" | "bearish" | "choppy";
type Frame = "day" | "week";
type Tone = "pos" | "neg" | undefined;

const REFRESH_MS = 60000;
const CALL_TIMEOUT_MS = 25000;
const SYMBOL = /^[A-Z0-9&-]{1,30}$/;
const PAD = { top: 12, right: 64, bottom: 22, left: 8 };
const UP = "var(--green)";
const DOWN = "var(--danger-text)";

// Bullish signals on shares whose daily range is at least this percent of the price did best in a replay of 3 years of Nifty 200 candles (docs/reference/order-blocks-indicator-test-2026-12-11.md).
const VOLATILE_PCT = 3.5;
const isVolatileMover = (r: OrderBlockBoardRow) => r.label === "bullish" && r.atrPct != null && r.atrPct >= VOLATILE_PCT;
const LABEL_WORD = { bullish: "Bullish", bearish: "Bearish", choppy: "Choppy" } as const;
const SHOWS: { key: Show; label: string }[] = [
  { key: "all", label: "All" },
  { key: "bullish", label: "Bullish" },
  { key: "bearish", label: "Bearish" },
  { key: "choppy", label: "Choppy" },
];
const FRAMES: { key: Frame; label: string }[] = [
  { key: "day", label: "Daily blocks" },
  { key: "week", label: "Weekly blocks" },
];
// Half the width of a ruler in percent of the price, and where the list is cut into groups by the distance to the nearer block.
const HALF: Record<Frame, number> = { day: 8, week: 16 };
const GROUPS: Record<Frame, { under: number; title: string }[]> = {
  day: [{ under: 1, title: "Within 1% of a block" }, { under: 2, title: "1% to 2% away" }, { under: 4, title: "2% to 4% away" }, { under: Infinity, title: "More than 4% away" }],
  week: [{ under: 2, title: "Within 2% of a weekly block" }, { under: 5, title: "2% to 5% away" }, { under: 10, title: "5% to 10% away" }, { under: Infinity, title: "More than 10% away" }],
};
const INTERVALS: { key: Interval; label: string }[] = [
  { key: "ONE_DAY", label: "Daily" },
  { key: "ONE_WEEK", label: "Weekly" },
  { key: "ONE_MONTH", label: "Monthly" },
  { key: "FIFTEEN_MINUTE", label: "15 min" },
];

const percent = (value: number | null | undefined) => (value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`);
// Green for a rise or no change, red for a fall, nothing when there is no figure.
const moveTone = (value: number | null | undefined): Tone => (value == null ? undefined : value >= 0 ? "pos" : "neg");
const sideTone = (side: string): Tone => (side === "bullish" ? "pos" : side === "bearish" ? "neg" : undefined);
const readingTone = (reading: string): Tone => (reading === "agrees" ? "pos" : reading === "disagrees" ? "neg" : undefined);

// "2026-12-10T09:15:00+05:30" as "10 Dec" for a day, "10 Dec 09:15" for 15 minutes.
function stamp(time: string, interval: Interval): string {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return time.slice(0, 16);
  const day = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
  if (interval !== "FIFTEEN_MINUTE") return day;
  return `${day} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}`;
}

function scannedText(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })} IST`;
}

// "10 Dec 26" for a day or week, "Dec 26" for a month, "10 Dec 09:15" for 15 minutes: the date the chart axis and the readout show.
function stampLong(time: string, interval: Interval): string {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return time.slice(0, 16);
  const zone = "Asia/Kolkata";
  if (interval === "FIFTEEN_MINUTE") return stamp(time, interval);
  if (interval === "ONE_MONTH") return date.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: zone });
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit", timeZone: zone });
}

const compact = (value: number) => (value >= 1e7 ? `${(value / 1e7).toFixed(2)} Cr` : value >= 1e5 ? `${(value / 1e5).toFixed(2)} L` : value >= 1e3 ? `${(value / 1e3).toFixed(1)} K` : String(value));

// Candles with the blocks as bands, a date axis, volume, an optional 20-candle average and a crosshair: touch or move over the chart and the readout above shows that candle.
function Chart({ data }: { data: OrderBlockResult }) {
  const { bars, zones } = data;
  const [hover, setHover] = useState<number | null>(null);
  const [average, setAverage] = useState(false);
  const [volume, setVolume] = useState(true);
  const [width, setWidth] = useState(900);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // A hidden chart measures 0: keep the last real width.
    const measure = () => { if (el.clientWidth > 0) setWidth(Math.max(300, Math.round(el.clientWidth))); };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  if (bars.length === 0) return <StateMessage kind="empty" text="Angel One returned no candles for this share." />;
  const priceH = (width < 520 ? 230 : 300) + (volume ? 0 : 60);
  const volTop = PAD.top + priceH + 12;
  const volH = volume ? 56 : 0;
  const height = PAD.top + priceH + (volume ? 12 + volH : 0) + 26;
  const prices = bars.flatMap((b) => [b.high, b.low]).concat(zones.flatMap((z) => [z.high, z.low]));
  const top = Math.max(...prices);
  const bottom = Math.min(...prices);
  const span = top - bottom || 1;
  const plotW = width - PAD.left - PAD.right;
  const step = plotW / bars.length;
  const x = (i: number) => PAD.left + i * step;
  const y = (price: number) => PAD.top + ((top - price) / span) * priceH;
  const ticks = [0, 1, 2, 3, 4].map((t) => top - (span * t) / 4);
  const marks = width < 520 ? 2 : 5;
  const dates = Array.from(new Set(Array.from({ length: marks + 1 }, (_, k) => Math.round((k * (bars.length - 1)) / marks))));
  const maxVol = Math.max(...bars.map((b) => b.volume ?? 0), 1);
  const smooth = bars.map((_, i) => (i < 19 ? null : bars.slice(i - 19, i + 1).reduce((s, b) => s + b.close, 0) / 20));
  const shownIndex = hover ?? bars.length - 1;
  const shown = bars[shownIndex];
  const before = shownIndex > 0 ? bars[shownIndex - 1].close : shown.open;
  const change = before ? ((shown.close - before) / before) * 100 : 0;
  const lastClose = bars[bars.length - 1].close;
  // Each block's words sit in its band; where two bands are close the lower words move down.
  const labelY: number[] = [];
  let labelAt = -Infinity;
  for (const k of zones.map((_, n) => n).sort((a, b) => zones[b].high - zones[a].high)) {
    labelAt = Math.max(y(zones[k].high) + 12, labelAt + 13);
    labelY[k] = labelAt;
  }
  const at = (event: { clientX: number; currentTarget: SVGSVGElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    setHover(Math.min(bars.length - 1, Math.max(0, Math.floor((px - PAD.left) / step))));
  };
  return (
    <div className={styles.chartWrap} ref={box}>
      <div className={styles.readout} aria-live="polite">
        <b>{stampLong(shown.time, data.interval)}</b>
        <span>O {blockPrice(shown.open)}</span>
        <span>H {blockPrice(shown.high)}</span>
        <span>L {blockPrice(shown.low)}</span>
        <span>C {blockPrice(shown.close)}</span>
        <span className={kit.tone} data-tone={moveTone(change)}>{percent(change)}</span>
        {shown.volume ? <span>Vol {compact(shown.volume)}</span> : null}
      </div>
      <svg className={styles.chart} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${data.symbol} candles with order blocks`} onPointerMove={at} onPointerDown={at} onPointerLeave={() => setHover(null)}>
        {ticks.map((price) => (
          <g key={price}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(price)} y2={y(price)} stroke="var(--line)" />
            {Math.abs(y(price) - y(lastClose)) < 16 ? null : <text x={width - PAD.right + 6} y={y(price) + 4} fill="var(--muted)" fontSize="11">{blockPrice(price)}</text>}
          </g>
        ))}
        {zones.map((z: OrderBlockZone, k) => {
          const start = Math.max(0, z.index);
          const colour = z.type === "bullish" ? UP : DOWN;
          const bandTop = y(z.high);
          const bandH = Math.max(2, y(z.low) - y(z.high));
          return (
            <g key={k}>
              <rect x={x(start)} y={bandTop} width={width - PAD.right - x(start)} height={bandH} fill={colour} fillOpacity={z.state === "fresh" ? 0.22 : 0.1} stroke={colour} strokeOpacity={0.6} strokeDasharray={z.state === "fresh" ? undefined : "4 3"} />
              <text x={width - PAD.right - 6} y={labelY[k]} textAnchor="end" fill={colour} fontSize="11">{z.type === "bullish" ? "Bullish" : "Bearish"} {z.state === "fresh" ? "fresh" : "touched"}{width >= 520 ? ` · ${stampLong(z.time, data.interval)}` : ""}</text>
            </g>
          );
        })}
        {bars.map((b, i) => {
          const colour = b.close >= b.open ? UP : DOWN;
          const bodyTop = y(Math.max(b.open, b.close));
          return (
            <g key={i}>
              <line x1={x(i) + step / 2} x2={x(i) + step / 2} y1={y(b.high)} y2={y(b.low)} stroke={colour} />
              <rect x={x(i) + step * 0.15} y={bodyTop} width={Math.max(1, step * 0.7)} height={Math.max(1, y(Math.min(b.open, b.close)) - bodyTop)} fill={colour} />
              {volume ? <rect x={x(i) + step * 0.15} y={volTop + volH - ((b.volume ?? 0) / maxVol) * volH} width={Math.max(1, step * 0.7)} height={Math.max(0, ((b.volume ?? 0) / maxVol) * volH)} fill={colour} fillOpacity={0.45} /> : null}
            </g>
          );
        })}
        {average ? (
          <polyline fill="none" stroke="var(--c2)" strokeWidth="2" strokeLinejoin="round" points={smooth.map((v, i) => (v == null ? "" : `${x(i) + step / 2},${y(v)}`)).filter(Boolean).join(" ")} />
        ) : null}
        <line x1={PAD.left} x2={width - PAD.right} y1={y(lastClose)} y2={y(lastClose)} stroke="var(--text)" strokeOpacity={0.55} strokeDasharray="3 4" />
        <rect x={width - PAD.right + 2} y={y(lastClose) - 9} width={PAD.right - 4} height={18} rx={4} fill="var(--text)" />
        <text x={width - PAD.right + 6} y={y(lastClose) + 4} fill="var(--bg)" fontSize="11" fontWeight="700">{blockPrice(lastClose)}</text>
        {dates.map((i) => (
          <g key={i}>
            <line x1={x(i) + step / 2} x2={x(i) + step / 2} y1={height - 24} y2={height - 20} stroke="var(--line-strong)" />
            <text x={Math.min(Math.max(x(i) + step / 2, 34), width - PAD.right - 34)} y={height - 7} textAnchor="middle" fill="var(--muted)" fontSize="11">{stampLong(bars[i].time, data.interval)}</text>
          </g>
        ))}
        {hover != null ? (
          <g pointerEvents="none">
            <line x1={x(hover) + step / 2} x2={x(hover) + step / 2} y1={PAD.top} y2={height - 26} stroke="var(--text)" strokeOpacity={0.5} />
            <line x1={PAD.left} x2={width - PAD.right} y1={y(shown.close)} y2={y(shown.close)} stroke="var(--text)" strokeOpacity={0.35} />
          </g>
        ) : null}
      </svg>
      <div className={styles.chartTools}>
        <button type="button" className={kit.pill} aria-pressed={volume} onClick={() => setVolume(!volume)}>Volume</button>
        <button type="button" className={kit.pill} aria-pressed={average} onClick={() => setAverage(!average)}><i className={styles.swatch} aria-hidden="true" />20-candle average</button>
      </div>
    </div>
  );
}

interface Nearest {
  support: OrderBlockZone | null;
  resistance: OrderBlockZone | null;
}

// Nearest bullish block under the price and bearish block over it, from the zones of one scan.
function nearestBlocks(data: OrderBlockResult): Nearest {
  const price = data.lastPrice;
  const under = data.zones.filter((z) => z.type === "bullish" && z.high <= price).sort((a, b) => b.high - a.high);
  const over = data.zones.filter((z) => z.type === "bearish" && z.low >= price).sort((a, b) => a.low - b.low);
  return { support: under[0] ?? null, resistance: over[0] ?? null };
}

// The candles of one share with its blocks, read from Angel One with the signed-in user's own login. Refreshes every minute; the server only asks Angel One when a new candle starts.
function ShareChart({ symbol, row, start, onClose }: { symbol: string; row: OrderBlockBoardRow | null; start: Interval; onClose: () => void }) {
  useBackClose(true, onClose);
  const [interval, setInterval_] = useState<Interval>(start);
  const [data, setData] = useState<OrderBlockResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const scan = useCallback(async () => {
    setLoading(true);
    const result = await apiPost<OrderBlockResult>(ENDPOINTS.orderBlocks.scan, { symbol, interval }, CALL_TIMEOUT_MS);
    setLoading(false);
    if (!result.ok || !result.data) {
      setError(result.error || "Angel One did not answer.");
      return;
    }
    setError("");
    setData(result.data);
  }, [symbol, interval]);

  useEffect(() => {
    scan();
    const timer = window.setInterval(whenVisible(scan), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [scan]);

  const ready = data && data.symbol === symbol && data.interval === interval ? data : null;
  const blocks = ready ? nearestBlocks(ready) : null;

  return (
    <Stack>
      <Panel
        title={`${symbol} chart`}
        hint="Green and red bands are the order blocks. A solid band is fresh (price has not come back); a dashed one has been touched."
        aside={
          <span className={styles.asideRow}>
            <Button small onClick={onClose}>Close</Button>
            <Seg label="Candle size" options={INTERVALS} value={interval} onChange={setInterval_} />
          </span>
        }
      >
        {error ? <StateMessage kind="error" text={error} onRetry={scan} /> : null}
        {!data && !error ? <StateMessage kind="loading" text="Reading candles from Angel One" /> : null}
        {ready && blocks ? (
          <>
            <div className={styles.chartBody}>
              <p className={styles.summary}>
                <b>{blockPrice(ready.lastPrice)}</b>
                <span>as of {stamp(ready.asOf, ready.interval)}{loading ? " · refreshing" : ""}</span>
              </p>
              <Chart data={ready} />
              <Facts
                wrap
                items={[
                  { label: "Bias", value: BIAS_WORD[ready.bias], tone: sideTone(ready.bias) },
                  { label: "Score", value: row ? (row.label === "choppy" ? "Choppy" : `${row.score} / 100`) : "Not on the board" },
                  { label: "Nearest support", value: blocks.support ? blockRange(blocks.support.low, blocks.support.high) : "—" },
                  { label: "Nearest resistance", value: blocks.resistance ? blockRange(blocks.resistance.low, blocks.resistance.high) : "—" },
                ]}
              />
              {ready.zones.length === 0 ? <p className={kit.note}>No unspent order block in these candles.</p> : null}
            </div>
            {ready.zones.length > 0 ? (
              <RowList
                label="Order blocks in these candles"
                heading="Blocks in these candles"
                rows={ready.zones.map((z, k) => ({
                  key: `${z.type}-${z.time}-${k}`,
                  title: z.type === "bullish" ? "Bullish block" : "Bearish block",
                  sub: `Candle of ${stamp(z.time, ready.interval)}`,
                  value: blockRange(z.low, z.high),
                  note: STATE_WORD[z.state],
                  tone: sideTone(z.type),
                }))}
              />
            ) : null}
          </>
        ) : null}
      </Panel>
      {ready && aiOpen ? (
        <>
          <AiCheck row={row} />
          <Button small look="quiet" className={styles.hide} onClick={() => setAiOpen(false)}>Hide the AI check</Button>
        </>
      ) : null}
      {ready && !aiOpen ? (
        <button type="button" className={styles.more} aria-expanded="false" onClick={() => setAiOpen(true)}>
          <span>
            <b>AI check</b>
            <small>{row?.aiVerdict ? `${AI_WORD[row.aiVerdict]}${row.aiConfidence != null ? `, confidence ${row.aiConfidence}%` : ""}` : "Not done yet"}</small>
          </span>
          <ChevronIcon />
        </button>
      ) : null}
    </Stack>
  );
}

const INDICATOR_NAME: Record<string, string> = {
  rsi14: "RSI (14)", ema_trend: "Closes above EMA 20/50/200", macd_hist: "MACD histogram", adx14: "ADX (14) trend strength", bollinger_pct_b: "Bollinger %B", volume_surge: "Volume vs 20-day average",
  updown_volume: "Up-day vs down-day volume", stochastic_k: "Stochastic %K", roc_20: "20-day change %", range_position: "52-week range position %", atr_pct: "Daily range (ATR %)", rel_strength_60: "60-day strength vs index %",
  ichimoku_cloud: "Close vs Ichimoku cloud %", trix15: "TRIX (15)", cpr_width: "Pivot range width %", linreg_trend: "50-day trend steadiness", weekly_trend: "Close vs 30-week average %", weekly_rsi: "Weekly RSI (14)",
  roc_60: "60-day change %", roc_5: "5-day change %", open_gap: "Opening gap %", zone_width: "Block height % of price",
};
// tested: what a replay of past blocks found for setups like this one. levels: where this setup stops holding and the 60-day high (buy side) or low (sell side), worked out from the candles.
type AiLevels = { broken: boolean; stop: number | null; target: number | null; risk_pct: number | null; reward_pct: number | null; reward_risk: number | null };
// fundamentals: what the share's filed results, promoter holding and coming events say, worked out by the agent's code from the filings stored for it (null on a check made before this existed).
type AiFact = { name: string; label: string; value: number | null; unit: string; reading: string; why: string };
type AiFundamentals = { available: boolean; reason: string; text: string; view: string; facts: AiFact[]; events: string[]; note: string };
// patterns: the recent chart patterns of good quality found on the daily candles by the agent's code, with a 0 to 5 rating from their quality, recency and count.
type AiPattern = { name: string; direction: string; kind: string; quality: number; age: number; date: string; note: string };
type AiPatterns = { text: string; note: string; stars: number | null; label: string; supporting: number; against: number; patterns: AiPattern[] };
type AiDetail = { indicators: { name: string; value: number | null; reading: string; why: string; measured?: boolean }[]; risks: string[]; tested: string; levels: AiLevels | null; fundamentals: AiFundamentals | null; patterns: AiPatterns | null };

function aiPatternsOf(given: unknown): AiPatterns | null {
  if (!given || typeof given !== "object") return null;
  const p = given as Record<string, unknown>;
  if (p.available !== true) return null;
  const word = (value: unknown) => (typeof value === "string" ? value : "");
  const rating = p.rating && typeof p.rating === "object" ? (p.rating as Record<string, unknown>) : null;
  return {
    text: word(p.text),
    note: word(p.note),
    stars: rating && typeof rating.stars === "number" ? rating.stars : null,
    label: rating ? word(rating.label) : "",
    supporting: rating && typeof rating.supporting === "number" ? rating.supporting : 0,
    against: rating && typeof rating.against === "number" ? rating.against : 0,
    patterns: Array.isArray(p.patterns) ? (p.patterns as AiPattern[]).filter((x) => x && typeof x.name === "string" && typeof x.quality === "number") : [],
  };
}

function aiFundamentalsOf(given: unknown): AiFundamentals | null {
  if (!given || typeof given !== "object") return null;
  const f = given as Record<string, unknown>;
  const word = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    available: f.available === true,
    reason: word(f.reason),
    text: word(f.text),
    view: word(f.view),
    note: word(f.note),
    facts: Array.isArray(f.facts) ? (f.facts as AiFact[]).filter((x) => x && typeof x.name === "string" && typeof x.label === "string") : [],
    events: Array.isArray(f.events) ? f.events.map((e) => word((e as { text?: unknown } | null)?.text)).filter(Boolean) : [],
  };
}

function aiDetailOf(row: OrderBlockBoardRow): AiDetail {
  try {
    const parsed = JSON.parse(row.aiDetail ?? "{}");
    return {
      indicators: Array.isArray(parsed.indicators) ? parsed.indicators : [],
      risks: Array.isArray(parsed.risks) ? parsed.risks : [],
      tested: typeof parsed.tested?.text === "string" ? parsed.tested.text : "",
      levels: parsed.levels && typeof parsed.levels === "object" && typeof parsed.levels.stop === "number" ? (parsed.levels as AiLevels) : null,
      fundamentals: aiFundamentalsOf(parsed.fundamentals),
      patterns: aiPatternsOf(parsed.patterns),
    };
  } catch {
    return { indicators: [], risks: [], tested: "", levels: null, fundamentals: null, patterns: null };
  }
}

// A fundamental figure with its unit: "15%", "20 times", "3 of 4".
const factValue = (fact: AiFact): string => (fact.value == null ? "—" : fact.unit === "%" ? `${fact.value}%` : `${fact.value} ${fact.unit ?? ""}`.trim());

const when = (age: number) => (age === 0 ? "latest candle" : age === 1 ? "1 day ago" : `${age} days ago`);

// The chart patterns behind the setup: a 0 to 5 rating from the quality, recency and count of recent patterns, then each pattern with what was measured.
function Patterns({ p }: { p: AiPatterns }) {
  const stars = p.stars == null ? "" : "★".repeat(p.stars) + "☆".repeat(5 - p.stars);
  return (
    <>
      <div className={styles.notes} data-after="true">
        <p className={kit.note}>
          <b>Chart patterns:</b> {p.stars != null ? <span title={`${p.stars} of 5`}>{stars} {p.label} ({p.supporting} for, {p.against} against)</span> : null}
          {p.patterns.length === 0 ? " No recent chart pattern of good quality was found." : null}
        </p>
      </div>
      {p.patterns.length > 0 ? (
        <RowList
          label="Chart patterns"
          rows={p.patterns.map((x) => ({ key: `${x.name}-${x.date}`, title: x.name, sub: x.note, value: `Quality ${x.quality}`, note: `${x.direction} · ${when(x.age)}`, tone: sideTone(x.direction) }))}
        />
      ) : null}
      {p.note ? <div className={styles.notes} data-after="true"><p className={kit.note}>{p.note}</p></div> : null}
    </>
  );
}

// The business behind the setup: the code's own sentence, the agent's reading of it, each figure with where it comes from, and what is due soon.
function Fundamentals({ f }: { f: AiFundamentals }) {
  const coming = f.events.length > 0 ? <p className={kit.note}><b>Coming up:</b> {f.events.join(" ")}</p> : null;
  if (!f.available) {
    return (
      <div className={styles.notes} data-after="true">
        <p className={kit.note}><b>Fundamentals:</b> {f.reason || "No filed results are stored for this share yet."}</p>
        {coming}
      </div>
    );
  }
  return (
    <>
      <div className={styles.notes} data-after="true">
        <p className={kit.note}><b>Fundamentals:</b> {f.text}</p>
        {f.view ? <p className={kit.note}>{f.view}</p> : null}
      </div>
      {f.facts.length > 0 ? (
        <RowList label="Fundamentals" rows={f.facts.map((x) => ({ key: x.name, title: x.label, sub: x.why, value: factValue(x), note: x.reading, tone: readingTone(x.reading) }))} />
      ) : null}
      {coming || f.note ? (
        <div className={styles.notes} data-after="true">
          {coming}
          {f.note ? <p className={kit.note}>{f.note}</p> : null}
        </div>
      ) : null}
    </>
  );
}

// The stop and the target of the setup as plain facts: a past test found no gain from trading to these levels, so they are shown as distances, not as a plan.
function levelsLine(levels: AiLevels): string {
  if (levels.broken) return `Levels: the price is already beyond the block's stop (${blockPrice(levels.stop)}), so the setup no longer holds.`;
  const far = (levels.target ?? 0) > (levels.stop ?? 0) ? "60-day high" : "60-day low";
  const parts = [`stop ${blockPrice(levels.stop)}${levels.risk_pct != null ? ` (${levels.risk_pct}% away)` : ""}`, `${far} ${blockPrice(levels.target)}${levels.reward_pct != null ? ` (${levels.reward_pct}% away)` : ""}`];
  return `Levels: ${parts.join(", ")}${levels.reward_risk != null ? `; the room to that ${far} is ${levels.reward_risk} times the distance to the stop` : ""}.`;
}

// What the AI agent made of this setup: its verdict, why, the indicators it relied on (the values and what each one says are computed from the candles, not written by the model) and the fundamentals.
function AiCheck({ row }: { row: OrderBlockBoardRow | null }) {
  if (!row || !row.aiVerdict) {
    return (
      <Panel title="AI check">
        <p className={kit.note}>Not done yet. The agent checks the ten best-scored shares once a day.</p>
      </Panel>
    );
  }
  const detail = aiDetailOf(row);
  const facts = [row.aiConfidence != null ? `Confidence ${row.aiConfidence}%` : "", row.aiVerifiedOn ? `checked ${formatDay(row.aiVerifiedOn)}` : ""].filter(Boolean).join(" · ");
  return (
    <Panel title="AI check" hint={facts || undefined} aside={<AiChip row={row} />}>
      {row.aiRationale || detail.tested || detail.levels ? (
        <div className={styles.notes}>
          {row.aiRationale ? <p className={styles.says}>{row.aiRationale}</p> : null}
          {detail.tested ? <p className={kit.note}><b>Past test:</b> {detail.tested}</p> : null}
          {detail.levels ? <p className={kit.note}>{levelsLine(detail.levels)}</p> : null}
        </div>
      ) : null}
      {detail.indicators.length > 0 ? (
        <RowList
          label="Indicators"
          heading="Indicators"
          rows={detail.indicators.map((i) => ({ key: i.name, title: INDICATOR_NAME[i.name] ?? i.name, sub: `${i.measured ? "Measured on past blocks. " : ""}${i.why}`, value: i.value ?? "—", note: i.reading, tone: readingTone(i.reading) }))}
        />
      ) : null}
      {detail.patterns ? <Patterns p={detail.patterns} /> : null}
      {detail.fundamentals ? <Fundamentals f={detail.fundamentals} /> : null}
      <div className={styles.notes} data-after="true">
        {detail.risks.length > 0 ? <p className={kit.note}>Risks: {detail.risks.join("; ")}.</p> : null}
        <p className={kit.note}>
          The values, and whether each one agrees with the setup, are worked out from the daily candles by fixed rules; the agent explains them. Its verdict is held to what a replay of about 100,000 past
          blocks on Nifty 200 shares found for setups like this one. It is a second opinion, not advice.
        </p>
      </div>
    </Panel>
  );
}

// The sectors of the shares scanned, with the average move of each, best first.
function Sectors({ rows }: { rows: OrderBlockBoardRow[] }) {
  const sectors = useMemo(() => {
    const groups = new Map<string, number[]>();
    for (const row of rows) {
      if (row.changePct == null) continue;
      const key = row.industry || "Other";
      groups.set(key, [...(groups.get(key) ?? []), row.changePct]);
    }
    return Array.from(groups, ([name, moves]) => ({ name, average: moves.reduce((a, b) => a + b, 0) / moves.length, count: moves.length })).sort((a, b) => b.average - a.average);
  }, [rows]);
  if (sectors.length === 0) return null;
  return (
    <ul className={styles.sectors} aria-label="Sectors by average move">
      {sectors.map((s) => (
        <li key={s.name} title={`${s.count} ${s.count === 1 ? "share" : "shares"}`}>
          <Chip tone="line">
            {s.name}
            <b className={kit.tone} data-tone={moveTone(s.average)}>{percent(s.average)}</b>
            <small>{s.count}</small>
          </Chip>
        </li>
      ))}
    </ul>
  );
}

type BlockState = keyof typeof STATE_WORD;

// A block beside the price: from and to are its lower and upper edge and gap is its distance, all in percent of the price.
interface Side {
  below: boolean;
  state: BlockState | null;
  from: number;
  to: number;
  gap: number;
}
type Pair = [Side | null, Side | null];

function sideOf(price: number, low: number | null, high: number | null, below: boolean, state: BlockState | null): Side | null {
  if (low == null || high == null || price <= 0) return null;
  const from = ((low - price) / price) * 100;
  const to = ((high - price) / price) * 100;
  return { below, state, from, to, gap: Math.max(0, below ? -to : from) };
}

// The support under the price and the resistance over it. The daily scan tells the state of the block in the direction the share leans only.
function sidesOf(row: OrderBlockBoardRow, frame: Frame): Pair {
  const price = row.lastPrice;
  if (price == null) return [null, null];
  if (frame === "week") return [sideOf(price, row.weekSupportLow, row.weekSupportHigh, true, row.weekSupportState), sideOf(price, row.weekResistanceLow, row.weekResistanceHigh, false, row.weekResistanceState)];
  return [
    sideOf(price, row.supportLow, row.supportHigh, true, row.zoneType === "bullish" ? row.zoneState : null),
    sideOf(price, row.resistanceLow, row.resistanceHigh, false, row.zoneType === "bearish" ? row.zoneState : null),
  ];
}

const nearOf = (pair: Pair): Side | null => pair.filter((b): b is Side => b != null).sort((a, b) => a.gap - b.gap)[0] ?? null;
const sideName = (b: Side) => (b.below ? "support" : "resistance");
// How far a block is; `inside` are the words for a price that is within the block.
const awayWords = (b: Side, digits: number, inside: string) => (b.gap === 0 ? inside : `${b.gap.toFixed(digits)}% ${b.below ? "below" : "above"}`);

// The ruler of one share: the centre line is the price now, support lies to its left and resistance to its right. A block beyond the scale is an arrow at the edge.
function Track({ pair, near, half }: { pair: Pair; near: Side | null; half: number }) {
  const at = (pct: number) => 50 + (Math.max(-half, Math.min(half, pct)) / half) * 50;
  const words = pair.map((b, k) => (b ? `${sideName(b)} block ${awayWords(b, 1, "around the price")}` : `no ${k === 0 ? "support" : "resistance"} block`)).join(", ");
  return (
    <span className={styles.track} role="img" aria-label={words}>
      {pair.map((b) => {
        if (!b) return null;
        const side = b.below ? "s" : "r";
        if (b.gap >= half) return <i key={side} className={styles.off} data-side={side} />;
        // Each band is pinned at the edge that faces the price.
        const edge = b.below ? { right: `${(100 - at(b.to)).toFixed(1)}%` } : { left: `${at(b.from).toFixed(1)}%` };
        return <i key={side} className={styles.band} data-side={side} data-near={b === near ? "true" : undefined} data-state={b.state ?? undefined} style={{ ...edge, width: `${Math.max(1.5, at(b.to) - at(b.from)).toFixed(1)}%` }} />;
      })}
      <i className={styles.now} />
    </span>
  );
}

// What the marks of a ruler mean, beside the list's title.
function RulerKey() {
  return (
    <ul className={styles.key} aria-label="How to read a ruler">
      <li><i className={styles.now} />price now</li>
      <li><i className={styles.band} data-side="s" data-near="true" />support, below the price</li>
      <li><i className={styles.band} data-side="r" data-near="true" />resistance, above it</li>
      <li><i className={styles.band} data-side="s" data-state="mitigated" />dashed: touched before</li>
    </ul>
  );
}

// The column names over the list on a wide screen, with the scale of the rulers.
function Scale({ half }: { half: number }) {
  const ticks = [`${half}% below`, `${half / 2}%`, "Price now", `${half / 2}%`, `${half}% above`];
  return (
    <div className={styles.scale} aria-hidden="true">
      <span>Share</span>
      <span className={styles.scaleEnd}>Price</span>
      <span className={styles.ticks}>{ticks.map((text, k) => <small key={k} style={{ left: `${k * 25}%` }}>{text}</small>)}</span>
      <span>Nearest block</span>
      <span>Leans</span>
      <span className={styles.scaleEnd}>Score</span>
    </div>
  );
}

// One share of the list: its name and price, its ruler, the nearer block in words, how it leans and its score. Pressing it opens the chart under it.
function RulerRow({ row, pair, near, half, open, onPick }: { row: OrderBlockBoardRow; pair: Pair; near: Side | null; half: number; open: boolean; onPick: () => void }) {
  const choppy = row.label === "choppy";
  return (
    <button type="button" className={styles.row} onClick={onPick} aria-expanded={open}>
      <span className={styles.name}>
        <Mono name={row.symbol} small />
        <span className={styles.nameText}><b>{row.symbol}</b><small>{row.industry}</small></span>
      </span>
      <span className={styles.px}>
        <b>{blockPrice(row.lastPrice)}</b>
        <small className={kit.tone} data-tone={moveTone(row.changePct)}>{percent(row.changePct)}</small>
      </span>
      <Track pair={pair} near={near} half={half} />
      <span className={styles.near}>
        {near ? (
          <>
            <b>{awayWords(near, 2, "Inside the block")}</b>
            <small>{near.state ? `${STATE_WORD[near.state].toLowerCase()} ` : ""}{sideName(near)}</small>
          </>
        ) : (
          <small>no block on either side</small>
        )}
      </span>
      <span className={styles.tags}>
        <Chip tone={sideTone(row.label)}>{LABEL_WORD[row.label]}</Chip>
        {isVolatileMover(row) ? <span title={`Daily range ${row.atrPct?.toFixed(1)}% of the price: bullish signals on such shares did best in a 3-year replay`}><Chip tone="line">Volatile mover</Chip></span> : null}
        <SignalChip row={row} />
        <AiChip row={row} />
      </span>
      <span className={styles.score}>
        <Ring value={choppy ? 0 : row.score} label={choppy ? "Choppy, no score" : `${LABEL_WORD[row.label]}, score ${row.score} of 100`} size={38} tone={row.label === "bearish" ? "neg" : choppy ? "quiet" : undefined}>
          {choppy ? "—" : row.score}
        </Ring>
      </span>
    </button>
  );
}

export default function OrderBlocks() {
  const board = useApi<OrderBlockBoard>(ENDPOINTS.orderBlocks.board);
  const [show, setShow] = useState<Show>("all");
  const [frame, setFrame] = useState<Frame>("day");
  const [symbol, setSymbol] = useState("");
  const [start, setStart] = useState<Interval>("ONE_DAY");
  const [typed, setTyped] = useState("");
  const opened = useRef<HTMLElement | null>(null);
  const markOpened = useCallback((el: HTMLElement | null) => { opened.current = el; }, []);
  const reload = board.reload;

  useEffect(() => {
    const timer = window.setInterval(whenVisible(reload), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  // A chart that opens starts at the top of the screen, with the list around it left where it was.
  useEffect(() => {
    if (symbol) opened.current?.scrollIntoView({ block: "start" });
  }, [symbol, start]);

  const rows = useMemo(() => board.data?.rows ?? [], [board.data]);
  const counts = useMemo(() => ({ all: rows.length, bullish: rows.filter((r) => r.label === "bullish").length, bearish: rows.filter((r) => r.label === "bearish").length, choppy: rows.filter((r) => r.label === "choppy").length }), [rows]);
  // Nearest first: the share closest to a block of the chosen kind leads the list.
  const listed = useMemo(
    () =>
      rows
        .filter((r) => show === "all" || r.label === show)
        .map((row) => {
          const pair = sidesOf(row, frame);
          return { row, pair, near: nearOf(pair) };
        })
        .sort((a, b) => (a.near?.gap ?? Infinity) - (b.near?.gap ?? Infinity) || a.row.symbol.localeCompare(b.row.symbol)),
    [rows, show, frame],
  );
  const groups = useMemo(() => {
    const cuts = GROUPS[frame];
    const near = cuts.map((group, k) => ({ title: group.title, list: listed.filter((x) => x.near && x.near.gap < group.under && x.near.gap >= (k ? cuts[k - 1].under : 0)) }));
    return [...near, { title: "No block on either side", list: listed.filter((x) => !x.near) }].filter((group) => group.list.length > 0);
  }, [listed, frame]);
  const picked = useMemo(() => rows.find((r) => r.symbol === symbol) ?? null, [rows, symbol]);
  const inList = listed.some((x) => x.row.symbol === symbol);
  const half = HALF[frame];

  // Pressing the open share again closes its chart.
  const pickShare = (next: string) => {
    if (next === symbol) {
      setSymbol("");
      return;
    }
    setStart(frame === "week" ? "ONE_WEEK" : "ONE_DAY");
    setSymbol(next);
  };

  const open = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = typed.trim().toUpperCase();
    if (SYMBOL.test(next) && next !== symbol) pickShare(next);
  };

  const chart = symbol ? <ShareChart key={`${symbol}-${start}`} symbol={symbol} row={picked} start={start} onClose={() => setSymbol("")} /> : null;

  return (
    <Stack>
      <PageHead
        title="Order Blocks"
        sub={`${rows.length > 0 ? `${rows.length} ` : ""}NSE shares, scanned every 15 minutes in market hours. Technical zones, not advice.${board.data?.scannedAt ? ` Last scan ${scannedText(board.data.scannedAt)}.` : ""}`}
      >
        <form className={styles.find} onSubmit={open}>
          <input className={kit.input} aria-label="Any NSE symbol" placeholder="Any NSE symbol" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <Button type="submit">Show chart</Button>
        </form>
      </PageHead>
      {board.loading && !board.data ? <StateMessage kind="loading" text="Loading the latest scan" /> : null}
      {board.error && !board.data ? <StateMessage kind="error" text={board.error} onRetry={board.reload} /> : null}
      {board.data && rows.length === 0 ? <StateMessage kind="empty" text="No scan yet. The first scan starts within a minute of the BSS tick and takes a few minutes." /> : null}
      {rows.length > 0 ? (
        <div className={styles.controls}>
          <Seg look="pills" label="Shares" options={SHOWS.map((s) => ({ ...s, count: counts[s.key] }))} value={show} onChange={setShow} />
          <Seg label="Blocks" options={FRAMES} value={frame} onChange={setFrame} />
        </div>
      ) : null}
      {/* A share that is not in the list below (typed in the box, or filtered away) shows its chart here. */}
      {symbol && !inList ? <div className={styles.found} ref={markOpened}>{chart}</div> : null}
      {rows.length > 0 ? (
        <>
          <Panel title={frame === "week" ? "Distance to the weekly blocks" : "Distance to the daily blocks"} hint={`Nearest first. Each ruler spans ${half}% of the price either side.`} aside={<RulerKey />}>
            <div className={styles.ruler}>
              <Scale half={half} />
              {listed.length === 0 ? (
                <div className={styles.none}><StateMessage kind="empty" text="No share on this list right now." /></div>
              ) : (
                <ul className={styles.rows}>
                  {groups.map((group) => (
                    <Fragment key={group.title}>
                      <li className={styles.group}><span>{group.title}</span><span>{group.list.length} {group.list.length === 1 ? "share" : "shares"}</span></li>
                      {group.list.map(({ row, pair, near }) => {
                        const isOpen = row.symbol === symbol;
                        return (
                          <li key={row.symbol} data-open={isOpen ? "true" : undefined} ref={isOpen ? markOpened : undefined}>
                            <RulerRow row={row} pair={pair} near={near} half={half} open={isOpen} onPick={() => pickShare(row.symbol)} />
                            {isOpen ? <div className={styles.detail}>{chart}</div> : null}
                          </li>
                        );
                      })}
                    </Fragment>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
          <Sectors rows={rows} />
        </>
      ) : null}
      <Panel title="How to read the board">
        <div className={styles.notes}>
          <p className={kit.note}>
            A block is a zone where large orders likely sat before a strong move. On a ruler the white centre line is the price now; a green band to its left is the support block below and a red-edged band to
            its right is the resistance block above. The nearer block is drawn stronger, and an arrow at the edge means the block lies beyond the scale.
          </p>
          <p className={kit.note}>
            The candles come from Angel One, or from Yahoo when Angel One does not give them. In market hours the price of a share is the last 15-minute one; after the close it is the day&apos;s closing price,
            the same as on the daily chart.
          </p>
          <p className={kit.note}>
            Score 0 to 100: up to 40 when the daily and 15-minute structure agree, up to 20 for how fresh the nearest block is, up to 40 for how close the price is to it. Rules: swing of 5 candles each side,
            a close beyond it breaks structure, the move is at least 1.5 times the average range, the block is the last opposite-colour candle at its start. Daily candles are read once a day and again after the close, 15-minute
            candles every 15 minutes.
          </p>
          <p className={kit.note}>
            Weekly blocks come from weekly candles built from five years of daily ones and carry no score: a replay of 10 years of candles found weekly blocks no better than holding, so read them as levels,
            not as buy or sell signals.
          </p>
          <p className={kit.note}>
            &quot;Volatile mover&quot; marks a bullish share whose daily range is 3.5% or more of its price: in a replay of 3 years of Nifty 200 candles those signals did best.
          </p>
        </div>
      </Panel>
    </Stack>
  );
}
