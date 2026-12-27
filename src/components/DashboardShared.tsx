"use client";

import { useState } from "react";

import { formatMoney, formatWhole, isMoneyMasked, MASKED_MONEY } from "@/lib/format";
import type { TransactionSummaryItem } from "@/lib/types";

import styles from "./TransactionsDashboard.module.css";

// What the dashboard views share: the kinds of a transaction, the short money form, one bar list, a number tile and a small trend line.

// The kinds a category belongs to, in the order they show. Money out is spending plus investments plus loans.
export const KIND_ORDER = ["expense", "income", "investment", "liability"];
export const KIND_LABEL: Record<string, string> = { expense: "Spending", income: "Income", investment: "Investments", liability: "Loans" };
export const KIND_NOUN: Record<string, string> = { expense: "spending", income: "income", investment: "investments", liability: "loans" };
export const KIND_COLOR: Record<string, string> = { expense: "var(--c2)", income: "var(--green)", investment: "var(--teal)", liability: "var(--warn)" };
export const KIND_CHIP: Record<string, string> = { expense: styles.kExp, income: styles.kInc, investment: styles.kInv, liability: styles.kLoan };
export const OUT_PARTS: Array<[string, string]> = [["expense", "spent"], ["investment", "invested"], ["liability", "loans"]];

export const whole = (amount: number): string => formatWhole(amount);

// ₹1.2L, ₹3.4Cr, ₹12k: short enough to sit on top of a bar or inside a row.
export function compact(amount: number): string {
  if (isMoneyMasked()) return MASKED_MONEY;
  const abs = Math.abs(amount);
  const trim = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace(/\.0$/, "");
  if (abs >= 1e7) return `₹${trim(abs / 1e7)}Cr`;
  if (abs >= 1e5) return `₹${trim(abs / 1e5)}L`;
  if (abs >= 1e3) return `₹${trim(abs / 1e3)}k`;
  return `₹${Math.round(abs)}`;
}

// A long name such as "Unspecified — source workbook does not identify funding account" is shown by its first part; the whole text is on hover and for a screen reader.
export function shortName(label: string): string {
  const name = label || "Other";
  const cut = name.split(/\s[—–-]\s/)[0];
  return cut.length < name.length && cut.length >= 3 ? cut : name;
}

// What a category row is worth: what came in for an income category, what went out for any other.
export const amountOf = (item: TransactionSummaryItem): number => ((item.kind ?? "expense") === "income" ? item.incoming : item.outgoing);

// The kinds that have a category in the list, in display order (kinds not known here come last).
export function kindsOf(items: TransactionSummaryItem[]): string[] {
  const found = Array.from(new Set(items.map((item) => item.kind ?? "expense")));
  return [...KIND_ORDER.filter((kind) => found.includes(kind)), ...found.filter((kind) => !KIND_ORDER.includes(kind))];
}

// The total of one kind (from the by-kind rows; the sum of the listed categories when those are missing).
export function kindTotal(kind: string, kinds: TransactionSummaryItem[], items: TransactionSummaryItem[]): number {
  const entry = kinds.find((item) => item.kind === kind);
  if (entry) return amountOf(entry);
  return items.filter((item) => (item.kind ?? "expense") === kind).reduce((sum, item) => sum + amountOf(item), 0);
}

export interface BarRow {
  key: string;
  label: string;
  value: number;
  of: string;
  incoming?: number;
}

// Rows of horizontal bars: the name with its share of the whole under it, the amount (with money in, labelled), and a bar sized against the largest row.
// Only the biggest few show at first; "Show all" opens the rest.
export function Bars({ rows, tone, folded = 6 }: { rows: BarRow[]; tone: "out" | "in"; folded?: number }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className={styles.empty}>Nothing here for these filters.</p>;
  const largest = Math.max(...rows.map((row) => row.value), 0);
  const shown = all ? rows : rows.slice(0, folded);
  return (
    <>
      <ul className={styles.bars}>
        {shown.map((row) => (
          <li key={row.key} className={styles.bar} title={row.label || "Other"}>
            <span className={styles.barHead}>
              <span className={styles.barLabel}>
                <b>{shortName(row.label)}</b>
                <small>{row.of}</small>
              </span>
              <span className={styles.barAmount}>
                <b className={tone === "in" ? styles.in : undefined}>{formatMoney(row.value)}</b>
                {row.incoming && row.incoming > 0 ? <small className={styles.in}>{formatMoney(row.incoming)} in</small> : null}
              </span>
            </span>
            <span className={`${styles.track} ${tone === "in" ? styles.trackIn : ""}`} aria-hidden="true">
              <i className={`${styles.fill} ${tone === "in" ? styles.fillIn : ""}`} style={{ width: `${largest > 0 ? Math.max((row.value / largest) * 100, row.value > 0 ? 2 : 0) : 0}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {rows.length > folded ? (
        <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll((now) => !now)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "in" | "out" | "danger" }) {
  return (
    <div className={`${styles.kpi} ${tone ? styles[`kpi_${tone}`] : ""}`}>
      <span>{label}</span>
      <b className={tone ? styles[tone] : undefined}>{value}</b>
      {sub ? <small>{sub}</small> : null}
    </div>
  );
}

// A thin line over the values (one point each), scaled to its own largest value. Decoration: the numbers are always shown beside it.
export function Sparkline({ values, color, width = 90, height = 22 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <span className={styles.noTrend}>–</span>;
  const top = Math.max(...values, 0);
  const step = width / (values.length - 1);
  const y = (value: number) => (top > 0 ? height - 2 - (value / top) * (height - 4) : height - 2);
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  return (
    <svg className={styles.spark} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
