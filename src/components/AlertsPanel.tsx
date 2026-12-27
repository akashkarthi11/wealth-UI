"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { apiPost } from "@/lib/api";
import { bankRoute, ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney, formatWhole } from "@/lib/format";
import type { AlertCandidate, AlertsData, BillAlert, SubscriptionPayments } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import styles from "./AlertsPanel.module.css";
import ConfirmDialog from "./ConfirmDialog";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

// How an alert's date is said: in 3 days, today, or 2 days ago (overdue).
function when(alert: BillAlert): string {
  const days = alert.daysLeft;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 1) return `in ${days} days`;
  return days === -1 ? "yesterday, overdue" : `${-days} days ago, overdue`;
}

// Closest amount to the bill first, then closest date to its due date.
export function rankCandidates(items: AlertCandidate[], amount: number | null, dueOn: string | null): AlertCandidate[] {
  const gap = (day: string) => (dueOn ? Math.abs(Date.parse(day) - Date.parse(dueOn)) : 0);
  return [...items].sort((a, b) => (amount === null ? 0 : Math.abs(a.amount - amount) - Math.abs(b.amount - amount)) || gap(a.day) - gap(b.day));
}

function AlertRow({ alert, busy, asking, linking, onAsk, onCancel, onPick, onSkip, onMarkPaid, onLink }: { alert: BillAlert; busy: boolean; asking: boolean; linking: AlertCandidate[] | null | undefined; onAsk: () => void; onCancel: () => void; onPick: (transactionId: string) => void; onSkip: () => void; onMarkPaid: () => void; onLink: (transactionId: string) => void }) {
  const overdue = alert.daysLeft < 0;
  const urgent = overdue || alert.daysLeft <= 1;
  const card = alert.kind === "card";
  const pickerId = useId();
  return (
    <li className={`${styles.item} ${urgent ? styles.urgent : ""}`} data-late={overdue ? "true" : undefined}>
      <div className={styles.line}>
        <span className={styles.main}>
          <b>{alert.title}</b>
          <small>
            {card ? "Payment due" : "Bill date"} {when(alert)} · {formatDay(alert.dueOn)}
            {alert.account && !card ? ` · from ${alert.account}` : ""}
          </small>
        </span>
        {alert.amount !== null ? <span className={styles.amount}><b>{formatMoney(alert.amount)}</b><small>{card ? "billed" : "due"}</small></span> : null}
        <span className={styles.actions}>
          {!card && alert.subscriptionId ? <button type="button" className={cardStyles.primary} disabled={busy} aria-expanded={linking !== undefined} aria-controls={pickerId} onClick={onMarkPaid} title="Pick the transaction that paid it">I paid this</button> : null}
          {card && alert.accountId ? <Link href={bankRoute(alert.accountId)} className={styles.open}>Open</Link> : <Link href={ROUTES.subscriptions} className={styles.open}>Open</Link>}
          <button type="button" className={cardStyles.secondary} disabled={busy} onClick={onAsk} title="Close this alert without a payment (paid another way, or no longer due)" aria-label={`Skip ${alert.title}: close without a payment`}>Skip</button>
        </span>
      </div>
      {asking ? (
        <ConfirmDialog title={`Skip ${alert.title}?`} confirmLabel={busy ? "Skipping…" : "Skip"} onCancel={onCancel} onConfirm={onSkip}>
          <p>Skip &quot;{alert.title}&quot; due {formatDay(alert.dueOn)}? It is closed without a payment.</p>
        </ConfirmDialog>
      ) : null}
      {linking !== undefined ? (
        <div className={styles.check} id={pickerId}>
          {linking === null ? <p role="status">Looking at your recent transactions…</p> : linking.length === 0 ? <p role="status">No unlinked payments in the last 90 days.</p> : (
            <>
              <p>Pick the transaction that paid {alert.title}. The next payment date then moves on.</p>
              <ul>
                {rankCandidates(linking, alert.amount, alert.dueOn).map((p, index) => (
                  <li key={p.transactionId}>
                    <span>
                      <b>{p.description || "Transaction"}{index === 0 ? <em className={styles.best}>Best match</em> : null}</b>
                      <small>{formatDay(p.day)} · {formatMoney(p.amount)}{p.account ? ` · ${p.account}` : ""}</small>
                    </span>
                    <button type="button" className={cardStyles.secondary} disabled={busy} onClick={() => onLink(p.transactionId)}>This one</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
      {alert.state === "check" ? (
        <div className={styles.check}>
          <p>Is one of these the payment? Pick it and the alert is cleared.</p>
          <ul>
            {rankCandidates(alert.candidates, alert.amount, alert.dueOn).map((c, index) => (
              <li key={c.transactionId}>
                <span>
                  <b>{c.description || "Transaction"}{index === 0 ? <em className={styles.best}>Best match</em> : null}</b>
                  <small>{formatDay(c.day)} · {formatMoney(c.amount)}{c.account ? ` · ${c.account}` : ""}</small>
                </span>
                <button type="button" className={cardStyles.secondary} disabled={busy} onClick={() => onPick(c.transactionId)}>This one</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

// The alerts: card and loan payments due, and subscription bill dates, from 5 days before the date until they are paid. A payment found in the transactions is linked to its alert and clears it; when
// several transactions could be the payment the alert asks which. A subscription's next payment date moves on once it is paid.
export default function AlertsPanel() {
  const { data, loading, error, reload } = useApi<AlertsData>(ENDPOINTS.bills.alerts, {});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [linking, setLinking] = useState<{ alertId: string; payments: AlertCandidate[] | null } | null>(null);

  async function pick(alertId: string, transactionId: string) {
    setBusy(true);
    setNotice("");
    const result = await apiPost<AlertsData>(ENDPOINTS.bills.confirm, { alertId, transactionId });
    setBusy(false);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    reload();
  }

  // Same flow as Subscriptions "I paid": load recent payments, then link the chosen one.
  async function markPaid(alert: BillAlert) {
    if (!alert.subscriptionId) return;
    if (linking?.alertId === alert.id) {
      setLinking(null);
      return;
    }
    setNotice("");
    setLinking({ alertId: alert.id, payments: null });
    const result = await apiPost<SubscriptionPayments>(ENDPOINTS.bills.subscriptionPayments, { id: alert.subscriptionId });
    if (!result.ok || !result.data) {
      setLinking(null);
      setNotice(result.ok ? "The payments could not be loaded." : result.error);
      return;
    }
    setLinking({ alertId: alert.id, payments: result.data.payments });
  }

  async function link(alert: BillAlert, transactionId: string) {
    setBusy(true);
    setNotice("");
    const result = await apiPost<AlertsData>(ENDPOINTS.bills.subscriptionLink, { id: alert.subscriptionId, transactionId });
    setBusy(false);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    setLinking(null);
    reload();
  }

  // A payment that needs none (paid another way, or no longer due) is closed; a subscription moves on to its next date.
  async function skip(alert: BillAlert) {
    setBusy(true);
    setNotice("");
    const result = await apiPost<AlertsData>(ENDPOINTS.bills.skip, { id: alert.id });
    setBusy(false);
    setAsking(null);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Checking your payments…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The alerts could not be loaded."} onRetry={reload} />;

  const late = data.items.filter((alert) => alert.daysLeft < 0);
  const sum = (list: BillAlert[]) => list.reduce((total, alert) => total + (alert.amount ?? 0), 0);

  return (
    <Stack>
      <PageHead title="Alerts" sub={`Card, loan and subscription payments, from ${data.windowDays} days before the date until they are paid.`} />
      {data.items.length > 0 ? (
        <StatRow items={[
          { label: "To pay", value: formatWhole(sum(data.items)), sub: data.items.length === 1 ? "1 payment" : `${data.items.length} payments` },
          { label: "Late", value: String(late.length), sub: late.length > 0 ? `${formatWhole(sum(late))} past its date` : "Nothing is past its date", tone: late.length > 0 ? "neg" : undefined },
        ]} />
      ) : null}
      <RefreshBar reload={reload} />
      <Panel
        title="Due now"
        hint="A payment found in your transactions is linked and removed from here. Skip closes an alert without a payment."
      >
        {data.linked > 0 ? <p className={styles.note} role="status">{data.linked === 1 ? "1 payment was found in your transactions and cleared." : `${data.linked} payments were found in your transactions and cleared.`}</p> : null}
        {notice ? <p className={styles.error} role="status">{notice}</p> : null}
        {data.items.length === 0 ? (
          <StateMessage kind="empty" text={`Nothing due in the next ${data.windowDays} days.`} />
        ) : (
          <ul className={styles.list}>
            {data.items.map((alert) => (
              <AlertRow key={alert.id} alert={alert} busy={busy} asking={asking === alert.id} linking={linking?.alertId === alert.id ? linking.payments : undefined} onMarkPaid={() => void markPaid(alert)} onLink={(transactionId) => void link(alert, transactionId)} onAsk={() => setAsking(alert.id)} onCancel={() => setAsking(null)} onPick={(transactionId) => void pick(alert.id, transactionId)} onSkip={() => void skip(alert)} />
            ))}
          </ul>
        )}
      </Panel>
    </Stack>
  );
}
