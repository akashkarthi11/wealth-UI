"use client";

import Link from "next/link";

import { ROUTES } from "@/lib/constants";
import { isMoneyMasked } from "@/lib/format";
import type { TransactionSummary } from "@/lib/types";

import { whole } from "./DashboardShared";
import styles from "./OverviewMonth.module.css";
import Panel from "./Panel";

// The last n months as yyyy-MM, oldest first, ending with the current month.
export function lastMonths(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (n - 1 - index), 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
}

// One amount per month: incoming for an income summary, outgoing for a spending one (a month with no rows is 0).
export function perMonth(summary: TransactionSummary | null, months: string[], side: "incoming" | "outgoing"): number[] {
  const byLabel = new Map((summary?.byMonth ?? []).map((item) => [item.label, item[side]]));
  return months.map((month) => byLabel.get(month) ?? 0);
}

const MONTH_NAME = new Intl.DateTimeFormat("en-IN", { month: "long" });
const nameOf = (month: string): string => MONTH_NAME.format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));

interface Part {
  key: string;
  label: string;
  amount: number;
  color: string;
}

// Home, "this month so far": where the month's income went, as one bar. Spent, invested and repaid (card and loan payments, not spending) are drawn against the income;
// what is left closes the bar. When more went out than came in the bar is scaled to what went out and the card says by how much. Shown once income and spending have loaded.
export default function OverviewMonth({ income, spending, repayments, invested }: {
  income: TransactionSummary | null;
  spending: TransactionSummary | null;
  repayments: TransactionSummary | null;
  invested: TransactionSummary | null;
}) {
  const months = lastMonths(2);
  const month = nameOf(months[1]);
  const title = `${month} so far`;
  const link = <Link href={ROUTES.transactions} className={styles.link}>Open transactions</Link>;
  if (!income || !spending) {
    return <Panel title={title}><p className={styles.text}>Loading this month…</p></Panel>;
  }
  const came = perMonth(income, months, "incoming")[1];
  const spent = perMonth(spending, months, "outgoing");
  const parts: Part[] = [
    { key: "spent", label: "Spent", amount: spent[1], color: "var(--c2)" },
    { key: "invested", label: "Invested", amount: perMonth(invested, months, "outgoing")[1], color: "var(--c1)" },
    { key: "repaid", label: "Cards and loans repaid", amount: perMonth(repayments, months, "outgoing")[1], color: "var(--c3)" },
  ].filter((part) => part.amount > 0);
  const out = parts.reduce((sum, part) => sum + part.amount, 0);
  const left = came - out;
  const scale = Math.max(came, out);
  if (scale <= 0) {
    return <Panel title={title} aside={link}><p className={styles.text}>Nothing is recorded for {month} yet.</p></Panel>;
  }
  const share = (amount: number) => `${Math.round((amount / scale) * 100)}%`;
  const says = left >= 0
    ? came > 0 ? `You have kept ${share(left)} of this month's income so far.` : ""
    : `${isMoneyMasked() ? "More" : `${whole(-left)} more`} went out than came in this month.`;

  return (
    <Panel title={title} aside={link}>
      <p className={styles.row}><span>Income</span><b>{whole(came)}</b></p>
      <div className={styles.bar} role="img" aria-label={`Of ${month}'s ${left >= 0 ? "income" : "money out"}: ${parts.map((part) => `${part.label.toLowerCase()} ${share(part.amount)}`).join(", ")}${left > 0 ? `, left ${share(left)}` : ""}`}>
        {parts.map((part) => <i key={part.key} style={{ flex: part.amount, background: part.color }} />)}
        {left > 0 ? <u style={{ flex: left }} /> : null}
      </div>
      <ul className={styles.key}>
        {parts.map((part) => (
          <li key={part.key}><i style={{ background: part.color }} aria-hidden="true" /><span>{part.label}<small>{share(part.amount)}</small></span><b>{whole(part.amount)}</b></li>
        ))}
        {left > 0 ? <li><i className={styles.rest} aria-hidden="true" /><span>Left<small>{share(left)}</small></span><b>{whole(left)}</b></li> : null}
      </ul>
      <p className={styles.text}>{says}{spent[0] > 0 ? ` In ${nameOf(months[0])} you spent ${whole(spent[0])} in all.` : ""}</p>
    </Panel>
  );
}
