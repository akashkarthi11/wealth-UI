"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { JvmCompact, JvmPool, JvmStatus } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import ConfirmDialog from "./ConfirmDialog";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import styles from "./JvmPanel.module.css";

const HINT =
  "What the BSS Java process holds right now. Heap is the app's objects; non-heap is loaded code and classes; buffers and thread stacks are outside both. " +
  "The process total is what the server counts against its RAM.";
const REFRESH_MS = 15000;
const KEEP = 80;
// Just above the 20 s the UI server waits for the BFF, so its answer is the one shown.
const FREE_TIMEOUT_MS = 25000;

const mb = (bytes: number | null | undefined): string => (bytes == null || bytes < 0 ? "—" : `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`);
const percent = (part: number, whole: number): number => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0);

const duration = (seconds: number): string => {
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  const hours = Math.floor(seconds / 3600);
  return hours < 48 ? `${hours}h ${Math.floor((seconds % 3600) / 60)}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

// The last readings of one figure as a small line, so a climb shows over time (kept in this page only, not saved).
function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return <p className={styles.empty}>The trend appears after a few readings (one every 15 seconds).</p>;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const points = values.map((v, i) => `${(i / (KEEP - 1)) * 300},${46 - ((v - low) / span) * 42}`).join(" ");
  return (
    <figure className={styles.trend}>
      <svg viewBox="0 0 300 50" preserveAspectRatio="none" role="img" aria-label="Process memory over the readings on this page">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption>
        Process memory since this page opened: low {mb(low)}, high {mb(high)}
      </figcaption>
    </figure>
  );
}

function Bar({ used, committed, max }: { used: number; committed: number; max: number }) {
  const whole = max > 0 ? max : committed;
  return (
    <span className={styles.bar} aria-hidden="true">
      <span className={styles.committed} style={{ width: `${percent(committed, whole)}%` }} />
      <span className={styles.used} style={{ width: `${percent(used, whole)}%` }} />
    </span>
  );
}

function PoolRows({ rows }: { rows: JvmPool[] }) {
  return (
    <ul className={styles.list}>
      {rows.map((row) => (
        <li key={`${row.kind}-${row.name}`} className={styles.row}>
          <span className={styles.name}>
            <b>{row.name}</b>
            <small>{row.kind === "buffer" ? "outside the heap" : row.kind}</small>
          </span>
          <Bar used={row.used} committed={row.committed} max={row.max} />
          <span className={styles.figure}>
            {mb(row.used)}
            <small>{row.max > 0 ? `of ${mb(row.max)}` : `held ${mb(row.committed)}`}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function JvmPanel() {
  const { data, loading, error, reload } = useApi<JvmStatus>(ENDPOINTS.admin.jvmStatus);
  const [history, setHistory] = useState<number[]>([]);
  const seen = useRef(0);
  const [asking, setAsking] = useState(false);
  const [freeing, setFreeing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // One full garbage collection in the BSS; the answer carries the figures before and after, so the result is said in numbers.
  async function freeMemory() {
    setAsking(false);
    if (freeing) return;
    setFreeing(true);
    setMessage(null);
    const result = await apiPost<JvmCompact>(ENDPOINTS.admin.jvmCompact, undefined, FREE_TIMEOUT_MS);
    setFreeing(false);
    if (!result.ok || !result.data) {
      const late = result.status === 0 || result.status >= 500 ? " The collection may still have run: press Refresh to see the figures." : "";
      setMessage({ ok: false, text: `${result.error || "The BSS did not answer."}${late}` });
      return;
    }
    const { before, after, tookMs } = result.data;
    const heap = before.heapCommitted - after.heapCommitted;
    const whole = before.processRss != null && after.processRss != null ? `Process total went from ${mb(before.processRss)} to ${mb(after.processRss)}. ` : "";
    const held = heap > 0 ? `Heap held went down by ${mb(heap)} (${mb(before.heapCommitted)} to ${mb(after.heapCommitted)}).` : `Heap held stayed at ${mb(after.heapCommitted)}: Java had nothing to hand back.`;
    setMessage({ ok: true, text: `${whole}${held} Heap in use is now ${mb(after.heapUsed)}. It took ${(tookMs / 1000).toFixed(1)}s.` });
    reload();
  }

  useEffect(() => {
    const timer = window.setInterval(whenVisible(reload), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  useEffect(() => {
    if (!data || data.takenAt === seen.current) return;
    seen.current = data.takenAt;
    const total = data.processRss ?? data.heapCommitted + data.nonHeapCommitted;
    setHistory((old) => [...old, total].slice(-KEEP));
  }, [data]);

  if (!data) {
    return (
      <Panel page title="JVM memory" hint={HINT}>
        {error ? <StateMessage kind="error" text={error} onRetry={reload} /> : <StateMessage kind="loading" text="Reading the BSS memory…" />}
      </Panel>
    );
  }

  const total = data.processRss ?? data.heapCommitted + data.nonHeapCommitted;
  const other = data.processRss == null ? null : Math.max(0, data.processRss - data.heapCommitted - data.nonHeapCommitted);
  const cards: { label: string; value: string; note?: string }[] = [
    { label: "Process total", value: mb(total), note: data.processRss == null ? "heap + non-heap held" : "counted by the server" },
    { label: "Heap used", value: mb(data.heapUsed), note: `held ${mb(data.heapCommitted)} of ${mb(data.heapMax)}` },
    { label: "Non-heap used", value: mb(data.nonHeapUsed), note: `held ${mb(data.nonHeapCommitted)}` },
    { label: "Other (stacks, native)", value: mb(other), note: `${data.threads} threads, peak ${data.peakThreads}` },
    { label: "In swap", value: mb(data.processSwap), note: "pushed out of RAM" },
    { label: "Server RAM free", value: mb(data.systemAvailable), note: `of ${mb(data.systemTotal)}` },
  ];

  return (
    <Panel
      page
      title="JVM memory"
      hint={HINT}
      aside={
        <span className={styles.actions}>
          <button type="button" className={styles.refresh} disabled={freeing} onClick={() => setAsking(true)}>
            {freeing ? "Freeing…" : "Free memory now"}
          </button>
          <button type="button" className={styles.refresh} onClick={reload}>
            Refresh
          </button>
        </span>
      }
    >
      {message ? (
        <p className={message.ok ? styles.ok : styles.bad} role="status">
          {message.text}
        </p>
      ) : null}
      {asking ? (
        <ConfirmDialog title="Free memory now?" confirmLabel="Free memory" onConfirm={() => void freeMemory()} onCancel={() => setAsking(false)}>
          <p>The BSS runs one full garbage collection. It pauses for a moment while it runs, so requests made in that moment wait.</p>
          <p>Only the heap can shrink. Loaded code, classes and thread stacks stay until the BSS restarts.</p>
        </ConfirmDialog>
      ) : null}
      <ul className={styles.cards}>
        {cards.map((card) => (
          <li key={card.label} className={styles.card}>
            <b>{card.value}</b>
            <span>{card.label}</span>
            {card.note ? <small>{card.note}</small> : null}
          </li>
        ))}
      </ul>
      <p className={styles.meta}>
        Running {duration(data.uptimeSeconds)} · {data.loadedClasses.toLocaleString()} classes loaded · {data.gcCount.toLocaleString()} garbage collections,{" "}
        {(data.gcTimeMs / 1000).toFixed(1)}s in total
      </p>
      <Trend values={history} />
      <h3 className={styles.group}>Memory areas</h3>
      <PoolRows rows={data.pools} />
      <h3 className={styles.group}>Buffers outside the heap</h3>
      <PoolRows rows={data.buffers} />
    </Panel>
  );
}
