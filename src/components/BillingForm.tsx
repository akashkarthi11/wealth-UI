"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { daysUntil, inDays, ordinal } from "@/lib/billing";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { Account } from "@/lib/types";

import facts from "./Facts.module.css";
import styles from "./AddAccountForm.module.css";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function Line({ label, day, next }: { label: string; day: number | null; next: string | null }) {
  const left = next ? daysUntil(next) : null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {day ? `${ordinal(day)} of every month` : "Not set"}
        {next && left !== null ? ` · next ${formatDay(next)} (${inDays(left)})` : ""}
      </dd>
    </div>
  );
}

// The bill date and the payment due date of a card or loan, each a day of the month. The owner sets them (any signed-in user, on their own account); they feed the reminders on the Overview.
export default function BillingForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [bill, setBill] = useState(account.billDay ? String(account.billDay) : "");
  const [due, setDue] = useState(account.dueDay ? String(account.dueDay) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>, clear = false) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<Account>(ENDPOINTS.accounts.billingUpdate, {
      accountId: account.id,
      billDay: clear || !bill ? null : Number(bill),
      dueDay: clear || !due ? null : Number(due),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    onSaved();
  }

  return (
    <>
      <dl className={facts.details}>
        <Line label="Bill date" day={account.billDay} next={account.nextBillOn} />
        <Line label="Payment due" day={account.dueDay} next={account.nextDueOn} />
      </dl>
      {open ? (
        <form className={styles.form} onSubmit={save} noValidate>
          <p className={styles.title}>Bill date and due date</p>
          <div className={styles.pair}>
            <div className={styles.row}>
              <label className={styles.label} htmlFor="billing-bill">Bill is made on</label>
              <select id="billing-bill" className={styles.input} value={bill} onChange={(event) => setBill(event.target.value)}>
                <option value="">Not set</option>
                {DAYS.map((d) => <option key={d} value={d}>{ordinal(d)} of the month</option>)}
              </select>
            </div>
            <div className={styles.row}>
              <label className={styles.label} htmlFor="billing-due">Payment is due on</label>
              <select id="billing-due" className={styles.input} value={due} onChange={(event) => setDue(event.target.value)}>
                <option value="">Not set</option>
                {DAYS.map((d) => <option key={d} value={d}>{ordinal(d)} of the month</option>)}
              </select>
            </div>
          </div>
          <p className={styles.hint}>In a month with fewer days, the last day of the month is used. The next due date shows as a reminder on the Overview.</p>
          <div className={styles.actions}>
            {error ? <span className={styles.error} role="alert">{error}</span> : <span />}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => { setOpen(false); setError(""); }} disabled={busy}>Cancel</button>
              {account.billDay || account.dueDay ? <button type="button" className={styles.secondary} onClick={(event) => save(event as unknown as FormEvent<HTMLFormElement>, true)} disabled={busy}>Clear</button> : null}
              <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      ) : (
        <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false">
          {account.billDay || account.dueDay ? "Change bill date and due date" : "+ Set bill date and due date"}
        </button>
      )}
    </>
  );
}
