"use client";

import { FormEvent, ReactNode, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatWhole } from "@/lib/format";
import type { AccountsOverview, AlertCandidate, Subscription, SubscriptionPayments, SubscriptionSuggestion, SubscriptionsData } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import cardStyles from "./ConnectionCard.module.css";
import { rankCandidates } from "./AlertsPanel";
import Button from "./Button";
import { PlusIcon } from "./icons";
import Mono from "./Mono";
import PageHead from "./PageHead";
import Panel from "./Panel";
import ConfirmDialog from "./ConfirmDialog";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow, { type StatItem } from "./StatRow";
import styles from "./SubscriptionsPanel.module.css";

const Svg = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const PencilIcon = () => <Svg><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="M13.5 6.5l4 4" /></Svg>;

const FREQUENCIES: [string, string][] = [
  ["weekly", "Every week"],
  ["monthly", "Every month"],
  ["quarterly", "Every 3 months"],
  ["half_yearly", "Every 6 months"],
  ["yearly", "Every year"],
];
const FREQUENCY_WORD = Object.fromEntries(FREQUENCIES) as Record<string, string>;
const SKIP_WORD: Record<string, string> = { weekly: "Skip this week", monthly: "Skip this month" };
const skipWord = (frequency: string) => SKIP_WORD[frequency] ?? "Skip this time";
const STATUS_WORD: Record<string, string> = { active: "Active", paused: "Paused", cancelled: "Cancelled" };
// How many times a year each frequency is paid, for the monthly cost.
const PER_YEAR: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 };
// Alerts show a bill from this many days before its date, so the chip warns in the same window.
const SOON_DAYS = 5;

// Whole days from today to a yyyy-MM-dd date (negative when it has passed), counted on the calendar so the hour does not matter.
function daysUntil(date: string, now = new Date()): number {
  const [y, m, d] = date.split("-").map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
}

function dueChip(date: string | null): { text: string; tone: "late" | "soon" | "" } {
  if (!date) return { text: "", tone: "" };
  const days = daysUntil(date);
  if (days < 0) return { text: days === -1 ? "1 day late" : `${-days} days late`, tone: "late" };
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days <= SOON_DAYS) return { text: days === 1 ? "Tomorrow" : `In ${days} days`, tone: "soon" };
  return { text: "", tone: "" };
}

interface Draft {
  id: string;
  name: string;
  amount: string;
  frequency: string;
  nextDueOn: string;
  accountId: string;
  // a credit card payment with no fixed amount: it shows the card's billed amount
  fromCard: boolean;
}

const EMPTY: Draft = { id: "", name: "", amount: "", frequency: "monthly", nextDueOn: "", accountId: "", fromCard: false };

// The accounts a subscription can be paid from: every open account that is not held for its holdings.
function accountChoices(overview: AccountsOverview | null): { id: string; label: string; card: boolean }[] {
  if (!overview) return [];
  return overview.banks.flatMap((bank) => bank.accounts).map((a) => ({ id: a.id, card: a.subtypeCode === "credit_card", label: `${a.bankName} · ${a.accountName}${a.maskedIdentifier ? ` ${a.maskedIdentifier}` : ""}` }));
}

function SubscriptionForm({ draft, accounts, busy, error, onChange, onSave, onCancel }: { draft: Draft; accounts: { id: string; label: string; card: boolean }[]; busy: boolean; error: string; onChange: (next: Draft) => void; onSave: () => void; onCancel: () => void }) {
  const onCard = accounts.some((a) => a.id === draft.accountId && a.card);
  const valid = draft.name.trim() !== "" && ((onCard && draft.fromCard) || Number(draft.amount) > 0) && /^\d{4}-\d{2}-\d{2}$/.test(draft.nextDueOn);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (valid && !busy) onSave();
  };
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label>
        <span className={pick.label}>Name</span>
        <input className={pick.input} value={draft.name} maxLength={60} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="Netflix" />
      </label>
      <div className={styles.pair}>
        <label>
          <span className={pick.label}>Amount (₹)</span>
          <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={onCard && draft.fromCard ? "" : draft.amount} disabled={onCard && draft.fromCard} placeholder={onCard && draft.fromCard ? "Billed amount" : ""} onChange={(e) => onChange({ ...draft, amount: e.target.value })} />
        </label>
        <label>
          <span className={pick.label}>How often</span>
          <select className={pick.input} value={draft.frequency} onChange={(e) => onChange({ ...draft, frequency: e.target.value })}>
            {FREQUENCIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.pair}>
        <label>
          <span className={pick.label}>Next payment date</span>
          <input className={pick.input} type="date" value={draft.nextDueOn} onChange={(e) => onChange({ ...draft, nextDueOn: e.target.value })} />
        </label>
        <label>
          <span className={pick.label}>Paid from</span>
          <select className={pick.input} value={draft.accountId} onChange={(e) => onChange({ ...draft, accountId: e.target.value, fromCard: accounts.some((a) => a.id === e.target.value && a.card) ? draft.fromCard : false })}>
            <option value="">Not set</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
      </div>
      {onCard ? (
        <label className={styles.help}>
          <input type="checkbox" checked={draft.fromCard} onChange={(e) => onChange({ ...draft, fromCard: e.target.checked })} /> Take the amount from the card&apos;s billed amount (for the card&apos;s own bill)
        </label>
      ) : null}
      <p className={styles.help}>When a payment like this shows in your transactions, it is linked here and the next payment date moves on by itself. With the paying account set, only that account is looked at.</p>
      {error ? <p className={styles.error} role="status">{error}</p> : null}
      <div className={styles.actions}>
        <button type="button" className={cardStyles.secondary} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className={cardStyles.primary} disabled={busy || !valid}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

// The Subscriptions: what is paid on a schedule, with the next payment date. Subscriptions are added here (or from a repeating charge found in the transactions); the Alerts screen shows one from 5 days
// before its date and, when the payment is found in the transactions, links it and moves the next payment date on.
export default function SubscriptionsPanel() {
  const list = useApi<SubscriptionsData>(ENDPOINTS.bills.subscriptions, {});
  const overview = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState<Subscription | null>(null);
  const [skipping, setSkipping] = useState<Subscription | null>(null);
  // The subscription whose payment is being picked from the transactions, and the transactions to pick from.
  const [linking, setLinking] = useState<{ id: string; payments: AlertCandidate[] | null } | null>(null);

  const accounts = accountChoices(overview.data);
  const reload = list.reload;

  async function send(endpoint: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setError("");
    const result = await apiPost<SubscriptionsData>(endpoint, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    reload();
    return true;
  }

  async function save() {
    if (!draft) return;
    const ok = await send(ENDPOINTS.bills.saveSubscription, { id: draft.id || null, name: draft.name.trim(), amount: draft.fromCard && accounts.some((a) => a.id === draft.accountId && a.card) ? null : Number(draft.amount), frequency: draft.frequency, nextDueOn: draft.nextDueOn, accountId: draft.accountId || null });
    if (ok) setDraft(null);
  }

  const edit = (s: Subscription) => setDraft({ id: s.id, name: s.name, amount: s.amount === null ? "" : String(s.amount), frequency: s.frequency, nextDueOn: s.nextDueOn ?? "", accountId: s.accountId ?? "", fromCard: s.amount === null });
  const fromSuggestion = (s: SubscriptionSuggestion) => setDraft({ id: "", name: s.name, amount: String(s.amount), frequency: s.frequency, nextDueOn: s.nextDueOn, accountId: s.accountId ?? "", fromCard: false });
  async function openLink(s: Subscription) {
    if (linking?.id === s.id) {
      setLinking(null);
      return;
    }
    setError("");
    setLinking({ id: s.id, payments: null });
    const result = await apiPost<SubscriptionPayments>(ENDPOINTS.bills.subscriptionPayments, { id: s.id });
    if (!result.ok || !result.data) {
      setLinking(null);
      setError(result.ok ? "The payments could not be loaded." : result.error);
      return;
    }
    setLinking({ id: s.id, payments: result.data.payments });
  }

  async function link(s: Subscription, transactionId: string) {
    if (await send(ENDPOINTS.bills.subscriptionLink, { id: s.id, transactionId })) setLinking(null);
  }

  async function skip(s: Subscription) {
    setSkipping(null);
    if ((await send(ENDPOINTS.bills.subscriptionSkip, { id: s.id })) && linking?.id === s.id) setLinking(null);
  }

  const status = (s: Subscription, next: string) => void send(ENDPOINTS.bills.subscriptionStatus, { id: s.id, status: next });

  if (list.loading && !list.data) return <StateMessage kind="loading" text="Loading your subscriptions…" />;
  if (list.error || !list.data) return <StateMessage kind="error" text={list.error || "The subscriptions could not be loaded."} onRetry={reload} />;
  const { subscriptions, suggestions } = list.data;
  const active = subscriptions.filter((s) => s.status === "active");
  // Active ones by next date first, then paused, then cancelled.
  const rank = (s: Subscription) => (s.status === "active" ? 0 : s.status === "paused" ? 1 : 2);
  const ordered = [...subscriptions].sort((a, b) => rank(a) - rank(b) || (a.nextDueOn ?? "9999").localeCompare(b.nextDueOn ?? "9999") || a.name.localeCompare(b.name));
  const monthly = active.reduce((sum, s) => sum + (s.amount === null ? 0 : (s.amount * (PER_YEAR[s.frequency] ?? 12)) / 12), 0);
  const upcoming = active.filter((s) => s.nextDueOn).sort((a, b) => (a.nextDueOn ?? "").localeCompare(b.nextDueOn ?? ""))[0] ?? null;

  const stats: StatItem[] = [
    { label: "Each month", value: formatWhole(Math.round(monthly)), sub: `${active.length} active${subscriptions.length > active.length ? ` · ${subscriptions.length - active.length} not active` : ""}` },
    { label: "Each year", value: formatWhole(Math.round(monthly * 12)), sub: "At today's prices" },
    ...(upcoming ? [{ label: "Next payment", value: formatDay(upcoming.nextDueOn), sub: upcoming.name }] : []),
  ];

  return (
    <Stack>
      <PageHead title="Subscriptions" sub="Charges that repeat. Each one shows in Alerts 5 days before its date.">
        {draft ? null : <Button look="primary" onClick={() => { setError(""); setDraft({ ...EMPTY }); }}><PlusIcon />Add subscription</Button>}
      </PageHead>
      {subscriptions.length > 0 ? <StatRow items={stats} /> : null}
      <RefreshBar reload={reload} />
      {suggestions.length > 0 ? (
        <Panel title="Repeating charges found" hint="The same text and amount about a month apart in your transactions, not yet in your subscriptions. Add one to keep track of its next payment.">
          <ul className={styles.list}>
            {suggestions.map((s) => (
              <li key={`${s.name}-${s.amount}`} className={`${styles.item} ${styles.suggest}`}>
                <Mono name={s.name} />
                <span className={styles.main}>
                  <b>{s.name}</b>
                  <small>Seen {s.count} times · last {formatDay(s.lastOn)}{s.account ? ` · ${s.account}` : ""}</small>
                </span>
                <span className={styles.amount}>{formatMoney(s.amount)}</span>
                <button type="button" className={styles.add} disabled={busy || draft !== null} onClick={() => fromSuggestion(s)}>+ Add</button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Panel
        title="Your subscriptions"
        hint="When a payment appears in your transactions it is linked and the next date moves on."
      >
        {draft ? <SubscriptionForm draft={draft} accounts={accounts} busy={busy} error={error} onChange={setDraft} onSave={() => void save()} onCancel={() => { setDraft(null); setError(""); }} /> : null}
        {!draft && error ? <p className={styles.error} role="status">{error}</p> : null}
        {subscriptions.length === 0 ? (
          <StateMessage kind="empty" text="No subscriptions yet. Add one, or pick a repeating charge from the list below." />
        ) : (
          <>
            <ul className={styles.list}>
              {ordered.map((s) => {
                const chip = s.status === "active" ? dueChip(s.nextDueOn) : { text: STATUS_WORD[s.status], tone: "" as const };
                return (
                  <li key={s.id} className={`${styles.item} ${s.status !== "active" ? styles.dim : ""}`}>
                    <Mono name={s.name} />
                    <span className={styles.main}>
                      <b>{s.name}</b>
                      <small>{FREQUENCY_WORD[s.frequency] ?? s.frequency}{s.account ? ` · ${s.account}` : ""}</small>
                    </span>
                    <span className={styles.amount}>{s.amount !== null ? formatMoney(s.amount) : "Amount not set"}</span>
                    <span className={styles.next}>
                      <b>{s.nextDueOn && s.status === "active" ? formatDay(s.nextDueOn) : "—"}</b>
                      {chip.text ? <small className={chip.tone === "late" ? styles.late : chip.tone === "soon" ? styles.soon : styles.state}>{chip.text}</small> : <small>Next payment</small>}
                    </span>
                    <span className={styles.buttons}>
                      {s.status === "active" && s.nextDueOn ? <button type="button" className={styles.textBtn} disabled={busy} title="Pick the transaction that paid it" aria-expanded={linking?.id === s.id} onClick={() => void openLink(s)}>I paid</button> : null}
                      {s.status === "active" && s.nextDueOn ? <button type="button" className={styles.textBtn} disabled={busy} title="Close the next payment without a transaction" aria-label={`${skipWord(s.frequency)}: ${s.name}`} onClick={() => setSkipping(s)}>{skipWord(s.frequency)}</button> : null}
                      {s.status !== "cancelled" ? (
                        <button type="button" role="switch" aria-checked={s.status === "active"} className={styles.switch} disabled={busy} title={s.status === "active" ? "Active: tap to pause" : "Paused: tap to resume"} aria-label={`${s.name}: ${s.status === "active" ? "active" : "inactive"}`} onClick={() => status(s, s.status === "active" ? "paused" : "active")}>
                          <i />
                        </button>
                      ) : null}
                      <button type="button" className={styles.icon} disabled={busy} title="Edit" aria-label={`Edit ${s.name}`} onClick={() => edit(s)}><PencilIcon /></button>
                      {s.status !== "cancelled" ? <button type="button" className={`${styles.textBtn} ${styles.stop}`} disabled={busy} aria-label={`Stop tracking ${s.name}`} onClick={() => setCancelling(s)}>Stop tracking</button> : <button type="button" className={styles.textBtn} disabled={busy} aria-label={`Reactivate ${s.name}`} onClick={() => status(s, "active")}>Reactivate</button>}
                    </span>
                    {linking?.id === s.id ? (
                      <div className={styles.link}>
                        {linking.payments === null ? <p>Looking at your recent transactions…</p> : linking.payments.length === 0 ? <p>No unlinked payments in the last 90 days.</p> : (
                          <>
                            <p>Pick the transaction that paid {s.name}. The next payment date then moves on.</p>
                            <ul>
                              {rankCandidates(linking.payments, s.amount, s.nextDueOn).map((p, index) => (
                                <li key={p.transactionId}>
                                  <span>
                                    <b>{p.description || "Transaction"}{index === 0 && s.amount !== null && Math.abs(p.amount - s.amount) < 0.005 ? <em className={styles.best}>Best match</em> : null}</b>
                                    <small>{formatDay(p.day)} · {formatMoney(p.amount)}{p.account ? ` · ${p.account}` : ""}{p.linkedOn ? ` · linked to the ${formatDay(p.linkedOn)} bill, moves here` : ""}</small>
                                  </span>
                                  <button type="button" className={cardStyles.secondary} disabled={busy} onClick={() => void link(s, p.transactionId)}>{p.linkedOn ? "Move here" : "This one"}</button>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Panel>
      {skipping ? (
        <ConfirmDialog title={`${skipWord(skipping.frequency)}: ${skipping.name}?`} confirmLabel="Skip" cancelLabel="Keep it" onCancel={() => setSkipping(null)} onConfirm={() => void skip(skipping)}>
          <p>The payment due {formatDay(skipping.nextDueOn)} is closed here and the next date moves on once.</p>
          <p>This does not stop the money being taken by the company or your bank.</p>
        </ConfirmDialog>
      ) : null}
      {cancelling ? (
        <ConfirmDialog title={`Stop tracking ${cancelling.name}?`} confirmLabel="Stop tracking" cancelLabel="Keep it" danger onCancel={() => setCancelling(null)} onConfirm={() => { status(cancelling, "cancelled"); setCancelling(null); }}>
          <p>You can add it again.</p>
          <p>This only stops tracking it here. It does not cancel the plan with the company.</p>
        </ConfirmDialog>
      ) : null}
    </Stack>
  );
}
