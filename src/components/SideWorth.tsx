"use client";

import Link from "next/link";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatWhole, isMoneyMasked } from "@/lib/format";
import { DEFAULT_RANGE, withToday } from "@/lib/netWorth";
import type { AccountsOverview, NetWorthHistory } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./SideWorth.module.css";

const W = 180;
const H = 30;

// The net worth at the foot of the side menu with its line over the chart's opening range: the same two reads the Overview makes. Nothing until the totals arrive.
export default function SideWorth() {
  const { data } = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const history = useApi<NetWorthHistory>(ENDPOINTS.accounts.netWorthHistory, { range: DEFAULT_RANGE });
  if (!data) return null;
  const values = history.data ? withToday(history.data, data.totals).map((point) => point.netWorth) : [];
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const line = values.map((value, index) => `${((index * W) / Math.max(values.length - 1, 1)).toFixed(1)},${(H - 2 - ((value - low) / span) * (H - 4)).toFixed(1)}`).join(" ");
  return (
    <Link href={ROUTES.overview} className={styles.card}>
      <small>Net worth</small>
      <b>{formatWhole(data.totals.netWorth)}</b>
      {values.length > 1 && !isMoneyMasked() ? (
        <svg className={styles.line} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={line} fill="none" stroke="var(--green)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}
    </Link>
  );
}
