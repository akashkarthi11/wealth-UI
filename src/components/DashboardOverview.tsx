"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";

import { categoryRows } from "@/lib/categories";
import { formatMoney } from "@/lib/format";
import type { TransactionSummary } from "@/lib/types";

import { compact, KIND_COLOR, KIND_LABEL, whole } from "./DashboardShared";
import styles from "./TransactionsDashboard.module.css";

const RADIUS = 78;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const RING_KINDS = ["expense", "investment", "liability"];

interface Props {
  data: TransactionSummary;
  // A chip lists that category's transactions; a legend row opens that group's categories.
  onPick?: (category: string, kind: string, none?: boolean) => void;
  onGroup?: (kind: string) => void;
}

// Design 2: one ring for what went out (spending, investments, loans), the net in the middle, a legend with each part's share, and the biggest categories as chips.
function Ring({ data, onPick, onGroup }: Props) {
  const kinds = data.byKind ?? [];
  const parts = RING_KINDS.map((kind) => ({ kind, amount: kinds.find((item) => item.kind === kind)?.outgoing ?? 0 })).filter((part) => part.amount > 0);
  const out = data.outgoing;
  let offset = 0;
  const [active, setActive] = useState<string | null>(null);
  // Hover or drag over the ring: the angle of the pointer says which part it is over (a mouse leaving the ring clears it; a finger keeps the part until it touches the middle).
  const pick = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = box.width / 200;
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    if (out <= 0 || Math.abs(Math.hypot(dx, dy) / scale - RADIUS) > 18) {
      if (event.pointerType === "mouse" || event.type !== "pointermove") setActive(null);
      return;
    }
    const fraction = ((((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) % 1) + 1) % 1;
    let end = 0;
    for (const part of parts) {
      end += part.amount / out;
      if (fraction < end) {
        setActive(part.kind);
        return;
      }
    }
    setActive(parts[parts.length - 1]?.kind ?? null);
  };
  const shown = parts.find((part) => part.kind === active) ?? null;
  const chips = categoryRows(data.byCategory).filter((row) => row.kind !== "income" && row.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5);
  return (
    <section className={styles.block} aria-label="Where the money went">
      <div className={styles.blockHead}>
        <h4 className={styles.blockTitle}>Where the money went</h4>
        <span className={styles.blockTotal}>{whole(out)} out</span>
      </div>
      <div className={styles.ringGrid}>
        <div
          className={styles.ring}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerUp={(event) => {
            if (event.pointerType !== "mouse") pick(event);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setActive(null);
          }}
        >
          <svg viewBox="0 0 200 200" role="img" aria-label={`Money out ${whole(out)}: ${parts.map((part) => `${KIND_LABEL[part.kind]} ${Math.round((part.amount / out) * 100)}%`).join(", ")}`}>
            <circle cx="100" cy="100" r={RADIUS} fill="none" strokeWidth="22" className={styles.ringBase} />
            {parts.map((part) => {
              const length = out > 0 ? (part.amount / out) * CIRCUMFERENCE : 0;
              const circle = (
                <circle
                  key={part.kind}
                  cx="100"
                  cy="100"
                  r={RADIUS}
                  fill="none"
                  strokeWidth={active === part.kind ? 27 : 22}
                  style={{ stroke: KIND_COLOR[part.kind], opacity: active && active !== part.kind ? 0.38 : 1 }}
                  strokeDasharray={`${Math.max(length - 2, 0)} ${CIRCUMFERENCE - length + 2}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += length;
              return circle;
            })}
          </svg>
          <div className={styles.ringMid} aria-live="polite">
            {shown ? (
              <>
                <span>{KIND_LABEL[shown.kind]}</span>
                <b style={{ color: KIND_COLOR[shown.kind] }}>{whole(shown.amount)}</b>
                <span>{out > 0 ? `${Math.round((shown.amount / out) * 100)}% of money out` : ""}</span>
              </>
            ) : (
              <>
                <span>Net</span>
                <b className={data.net >= 0 ? styles.in : styles.danger}>{data.net >= 0 ? "+" : "−"}{compact(data.net)}</b>
                <span>in − out</span>
              </>
            )}
          </div>
        </div>
        <div>
          <p className={styles.ringHint}>Hover or drag over the ring to see each part.</p>
          <div className={styles.legend}>
            {parts.map((part) => (
              <button key={part.kind} type="button" className={`${styles.legendRow} ${styles.legendBtn} ${active === part.kind ? styles.legendOn : ""}`} onMouseEnter={() => setActive(part.kind)} onMouseLeave={() => setActive(null)} onClick={() => onGroup?.(part.kind)} title={`See the ${KIND_LABEL[part.kind]} categories`}>
                <i style={{ background: KIND_COLOR[part.kind] }} />
                <span>
                  {KIND_LABEL[part.kind]}
                  <small>{out > 0 ? `${Math.round((part.amount / out) * 100)}% of money out` : ""}</small>
                </span>
                <b>{formatMoney(part.amount)}</b>
              </button>
            ))}
            <div className={styles.legendRow}>
              <i style={{ background: KIND_COLOR.income }} />
              <span>
                Money in
                <small>Income received</small>
              </span>
              <b className={styles.in}>{formatMoney(data.incoming)}</b>
            </div>
          </div>
          {chips.length > 0 ? (
            <div className={styles.chips} aria-label="Biggest categories">
              {chips.map((row) => (
                <button key={row.key} type="button" className={`${styles.chip} ${styles.chipBtn}`} title={`${row.label}: ${formatMoney(row.amount)}. List these transactions below.`} onClick={() => onPick?.(row.label, row.kind, row.none)}>
                  {row.label}
                  <b>{compact(row.amount)}</b>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

// The first view: the ring.
export default function DashboardOverview(props: Props) {
  return <Ring {...props} />;
}
