"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Account } from "@/lib/types";

import styles from "./AddAccountForm.module.css";

const PAYOUTS = [["cumulative", "At maturity"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["yearly", "Yearly"]] as const;
const COMPOUNDING = [["simple", "Simple"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half_yearly", "Half-yearly"], ["yearly", "Yearly"]] as const;

// Today as YYYY-MM-DD in the browser's own day, the latest a balance can be dated.
const today = () => new Date().toISOString().slice(0, 10);

// Admin only (the BSS refuses anyone else). Records the balance of an account that has one: verified = read from the bank, reported = an estimate.
export function RecordBalanceForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [asOf, setAsOf] = useState(today());
  const [status, setStatus] = useState("verified");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const valid = amount.trim() !== "" && Number.isFinite(Number(amount));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<{ stored: boolean; reason: string | null }>(ENDPOINTS.accounts.recordBalance, {
      accountId: account.id,
      balance: Number(amount),
      status,
      // Midday of the chosen day (so it is not in the future when the day is today), or now for today.
      asOf: asOf === today() ? undefined : `${asOf}T12:00:00.000Z`,
      note: note.trim() || undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    if (!result.data?.stored) {
      setMessage({ ok: false, text: "A balance is already saved for that moment." });
      return;
    }
    setOpen(false);
    setAmount("");
    setNote("");
    onSaved();
  }

  if (!open) {
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false" aria-controls="record-balance">
        + Record balance
      </button>
    );
  }
  return (
    <form id="record-balance" className={styles.form} onSubmit={save} noValidate>
      <p className={styles.title}>Record the balance of {account.accountName}</p>
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="balance-amount">Balance ({account.currency})</label>
          <input id="balance-amount" className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.-]/g, ""))} autoFocus />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="balance-day">As of</label>
          <input id="balance-day" className={styles.input} type="date" max={today()} value={asOf} onChange={(event) => setAsOf(event.target.value)} />
        </div>
      </div>
      <div className={styles.row}>
        <label className={styles.label} htmlFor="balance-status">Where it comes from</label>
        <select id="balance-status" className={styles.input} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="verified">Read from the bank (verified)</option>
          <option value="reported">An estimate (reported)</option>
        </select>
      </div>
      <div className={styles.row}>
        <label className={styles.label} htmlFor="balance-note">Note (optional)</label>
        <input id="balance-note" className={styles.input} type="text" autoComplete="off" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      <div className={styles.actions}>
        {message ? <span className={message.ok ? undefined : styles.error} role="alert">{message.text}</span> : <span />}
        <span className={styles.buttons}>
          <button type="button" className={styles.secondary} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}

// Admin only. One tap marks the shown balance as read from the bank: it saves the same amount again, as verified, dated now.
export function ConfirmBalanceButton({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (account.balance === null || account.balance === undefined || account.balanceStatus === "verified" || account.combinedCardId) return null;

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<{ stored: boolean; reason: string | null }>(ENDPOINTS.accounts.recordBalance, {
      accountId: account.id,
      balance: account.balance,
      status: "verified",
      note: "Confirmed as correct",
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <>
      <button type="button" className={styles.open} onClick={() => void confirm()} disabled={busy} title="Mark this balance as correct (verified)">
        {busy ? "Saving…" : "✓ Confirm balance"}
      </button>
      {error ? <span className={styles.error} role="alert">{error}</span> : null}
    </>
  );
}

// Admin only. Changes the terms of a fixed deposit; a box left empty keeps the saved value.
export function FdTermsForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [principal, setPrincipal] = useState(account.fdPrincipal === null ? "" : String(account.fdPrincipal));
  const [bookedOn, setBookedOn] = useState(account.fdBookedOn ?? "");
  const [maturityOn, setMaturityOn] = useState(account.fdMaturityOn ?? "");
  const [payout, setPayout] = useState(account.fdPayout ?? "cumulative");
  const [compounding, setCompounding] = useState(account.fdCompounding ?? "quarterly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = principal === "" || Number(principal) > 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<Account>(ENDPOINTS.accounts.fdTermsUpdate, {
      accountId: account.id,
      fdTerms: {
        ...(principal ? { principal: Number(principal) } : {}),
        ...(bookedOn ? { bookedOn } : {}),
        ...(maturityOn ? { maturityOn } : {}),
        payout,
        compounding,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    onSaved();
  }

  if (!open) {
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false" aria-controls="fd-terms">
        Change deposit terms
      </button>
    );
  }
  return (
    <form id="fd-terms" className={styles.form} onSubmit={save} noValidate>
      <p className={styles.title}>Deposit terms</p>
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="fd-principal">Amount deposited</label>
          <input id="fd-principal" className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={principal} onChange={(event) => setPrincipal(event.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="fd-payout">Interest paid</label>
          <select id="fd-payout" className={styles.input} value={payout} onChange={(event) => setPayout(event.target.value)}>
            {PAYOUTS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="fd-booked">Booked on</label>
          <input id="fd-booked" className={styles.input} type="date" value={bookedOn} onChange={(event) => setBookedOn(event.target.value)} />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="fd-maturity">Matures on</label>
          <input id="fd-maturity" className={styles.input} type="date" value={maturityOn} onChange={(event) => setMaturityOn(event.target.value)} />
        </div>
      </div>
      <div className={styles.row}>
        <label className={styles.label} htmlFor="fd-compounding">Interest added</label>
        <select id="fd-compounding" className={styles.input} value={compounding} onChange={(event) => setCompounding(event.target.value)}>
          {COMPOUNDING.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <div className={styles.actions}>
        {error ? <span className={styles.error} role="alert">{error}</span> : <span />}
        <span className={styles.buttons}>
          <button type="button" className={styles.secondary} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}

// Admin only. Closing stops the account's interest and takes it out of the totals (it moves to Closed accounts, history stays); reopening reverses it. Closing asks once more.
export function AccountStatusForm({ account, onChanged }: { account: Account; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const closed = account.status === "closed";
  if (account.status !== "active" && !closed) return null;

  async function change() {
    setBusy(true);
    setError("");
    const result = await apiPost<Account>(closed ? ENDPOINTS.accounts.reopen : ENDPOINTS.accounts.close, { accountId: account.id });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setConfirming(false);
    onChanged();
  }

  if (!closed && !confirming) {
    return <button type="button" className={styles.open} onClick={() => setConfirming(true)}>Close this account</button>;
  }
  return (
    <div className={styles.form}>
      <p className={styles.title}>{closed ? "This account is closed" : "Close this account?"}</p>
      <p className={styles.hint}>{closed ? "It is not counted in the totals and earns no interest. Reopen it to count it again." : "Interest stops and it leaves the totals. It moves to Closed accounts and its history stays."}</p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className={styles.actions}><span /><span className={styles.buttons}>
        {closed ? null : <button type="button" className={styles.secondary} onClick={() => setConfirming(false)} disabled={busy}>Keep it</button>}
        <button type="button" className={styles.primary} onClick={() => void change()} disabled={busy}>{busy ? "Saving…" : closed ? "Reopen account" : "Close account"}</button>
      </span></div>
    </div>
  );
}
