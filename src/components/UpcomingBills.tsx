"use client";

import Link from "next/link";

import { dayFromToday, daysUntil, inDays } from "@/lib/billing";
import { bankRoute, ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { Account, AlertsData, SubscriptionsData } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { whole } from "./DashboardShared";
import { plural } from "./fixes";
import Panel from "./Panel";
import RowList, { type RowItem } from "./RowList";
import styles from "./UpcomingBills.module.css";

// How far ahead the card looks, today included.
const DAYS = 14;
const ROWS = 5;

interface Due extends RowItem {
  days: number;
  amount: number;
}

const when = (days: number, day: string) => `${days < 0 ? `${plural(-days, "day", "days")} late` : `Due ${inDays(days)}`} · ${formatDay(day)}`;

// Home, "Next two weeks": the payments in Alerts that are not paid yet (late ones first), the subscriptions that fall due in the window, and the day a card's bill is made.
// A strip of the 14 days marks the days something falls on. A payment found in the transactions leaves Alerts, and so leaves here.
export default function UpcomingBills({ accounts }: { accounts: Account[] }) {
  const alerts = useApi<AlertsData>(ENDPOINTS.bills.alerts, {});
  const subscriptions = useApi<SubscriptionsData>(ENDPOINTS.bills.subscriptions, {});
  const items = alerts.data?.items ?? [];
  const alerted = new Set(items.map((alert) => alert.subscriptionId).filter(Boolean));

  const dues: Due[] = [
    ...items.map((alert) => ({
      key: `alert-${alert.id}`,
      href: ROUTES.alerts,
      title: alert.title,
      sub: when(alert.daysLeft, alert.dueOn),
      value: alert.amount !== null ? whole(alert.amount) : alert.daysLeft < 0 ? "Late" : undefined,
      late: alert.daysLeft < 0,
      days: alert.daysLeft,
      amount: alert.amount ?? 0,
    })),
    ...(subscriptions.data?.subscriptions ?? [])
      .filter((sub) => sub.status === "active" && sub.nextDueOn && !alerted.has(sub.id))
      .map((sub) => ({ sub, days: daysUntil(sub.nextDueOn as string) }))
      .filter(({ days }) => days >= 0 && days < DAYS)
      .map(({ sub, days }) => ({
        key: `sub-${sub.id}`,
        href: ROUTES.subscriptions,
        title: sub.name,
        sub: when(days, sub.nextDueOn as string),
        value: sub.amount !== null ? whole(sub.amount) : undefined,
        days,
        amount: sub.amount ?? 0,
      })),
    ...accounts
      .filter((account) => account.category === "LIABILITY" && account.nextBillOn)
      .map((account) => ({ account, days: daysUntil(account.nextBillOn as string) }))
      .filter(({ days }) => days >= 0 && days < DAYS)
      .map(({ account, days }) => ({
        key: `bill-${account.id}`,
        href: bankRoute(account.id),
        title: account.accountName,
        sub: `Bill made ${inDays(days)} · ${formatDay(account.nextBillOn)}`,
        days,
        amount: 0,
      })),
  ].sort((a, b) => a.days - b.days);

  const going = dues.reduce((sum, due) => sum + due.amount, 0);
  const marked = new Set(dues.map((due) => due.days));
  const strip = Array.from({ length: DAYS }, (_, offset) => ({ offset, day: dayFromToday(offset) }));
  const falls = strip.filter(({ offset }) => marked.has(offset)).map(({ day }) => formatDay(day));
  const checking = alerts.loading && !alerts.data;

  return (
    <Panel title="Next two weeks" aside={going > 0 ? <span className={styles.going}>{whole(going)} going out</span> : undefined}>
      <div className={styles.days} role="img" aria-label={falls.length > 0 ? `Something falls on ${falls.join(", ")}` : "Nothing falls in the next two weeks"}>
        {strip.map(({ offset, day }) => (
          <span key={day} data-today={offset === 0 ? "true" : undefined} data-due={marked.has(offset) ? "true" : undefined}>
            {Number(day.slice(8))}
            <u />
          </span>
        ))}
      </div>
      {dues.length > 0 ? (
        <>
          <RowList rows={dues.slice(0, ROWS)} label="Next two weeks" />
          {dues.length > ROWS ? <Link href={ROUTES.alerts} className={styles.all}>All {dues.length} · open Alerts</Link> : null}
        </>
      ) : (
        <p className={styles.clear}>{checking ? "Checking…" : "Nothing falls due in the next two weeks."}</p>
      )}
    </Panel>
  );
}
