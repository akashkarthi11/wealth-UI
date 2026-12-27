"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney, formatStamp } from "@/lib/format";
import type { Account } from "@/lib/types";

import facts from "./Facts.module.css";
import styles from "./AddAccountForm.module.css";

const num = (value: number | null) => (value === null || value === undefined ? "" : String(value));

// What a credit card is worth to you right now: the limit, what is billed and what is not yet billed, and what is left to spend. The figures come from the owner (or later from a statement); each can be left empty.
function Figures({ account }: { account: Account }) {
  const limit = account.creditLimit;
  const billed = account.billedAmount ?? 0;
  const unbilled = account.unbilledAmount ?? 0;
  const owed = billed + unbilled;
  const hasAny = limit !== null || account.billedAmount !== null || account.unbilledAmount !== null;
  if (!hasAny) return <p className={facts.empty}>No limit, billed or unbilled amount set yet.</p>;
  return (
    <>
    <dl className={facts.details}>
      {limit !== null ? <div><dt>Credit limit</dt><dd>{formatMoney(limit, account.currency)}</dd></div> : null}
      <div><dt>Billed</dt><dd>{account.billedAmount !== null ? formatMoney(billed, account.currency) : "—"}</dd></div>
      <div><dt>Unbilled</dt><dd>{account.unbilledAmount !== null ? formatMoney(unbilled, account.currency) : "—"}</dd></div>
      <div><dt>Billed + unbilled</dt><dd>{formatMoney(owed, account.currency)}</dd></div>
      {limit !== null && limit > 0 ? (
        <div>
          <dt>Available to spend</dt>
          <dd>{formatMoney(limit - owed, account.currency)} · {Math.min(100, Math.round((owed / limit) * 100))}% of the limit used</dd>
        </div>
      ) : null}
      {account.cardAmountsAsOf ? <div><dt>Set on</dt><dd>{formatStamp(account.cardAmountsAsOf)}</dd></div> : null}
    </dl>
    {account.cardAmountsRolled ? <p className={facts.empty}>Billed and unbilled are updated for card spends, payments and bill days since they were set. Set them again from a statement to correct them.</p> : null}
    </>
  );
}

// The limit, the billed and the unbilled amount of a credit card. The owner sets them (any signed-in user, on their own card); the Banks and Overview totals show what the cards are billed and not yet billed.
export default function CardForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(num(account.creditLimit));
  const [billed, setBilled] = useState(num(account.billedAmount));
  const [unbilled, setUnbilled] = useState(num(account.unbilledAmount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const amount = (text: string) => (text.trim() === "" ? null : Number(text));
  const valid = [limit, billed, unbilled].every((text) => text.trim() === "" || (Number.isFinite(Number(text)) && Number(text) >= 0));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<Account>(ENDPOINTS.accounts.cardUpdate, {
      accountId: account.id,
      creditLimit: amount(limit),
      billedAmount: amount(billed),
      unbilledAmount: amount(unbilled),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    onSaved();
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, hint?: string) => (
    <div className={styles.row}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <input id={id} className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={value} placeholder="Not set" onChange={(event) => set(event.target.value.replace(/[^\d.]/g, ""))} />
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );

  return (
    <>
      <Figures account={account} />
      {open ? (
        <form className={styles.form} onSubmit={save} noValidate>
          <p className={styles.title}>Limit, billed and unbilled</p>
          {field("card-limit", "Credit limit", limit, setLimit)}
          <div className={styles.pair}>
            {field("card-billed", "Billed amount", billed, setBilled, "The last bill: what you have to pay.")}
            {field("card-unbilled", "Unbilled amount", unbilled, setUnbilled, "Spent since that bill.")}
          </div>
          <div className={styles.actions}>
            {error ? <span className={styles.error} role="alert">{error}</span> : <span />}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => { setOpen(false); setError(""); }} disabled={busy}>Cancel</button>
              <button type="submit" className={styles.primary} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      ) : (
        <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false">
          {account.creditLimit !== null || account.billedAmount !== null || account.unbilledAmount !== null ? "Change limit, billed and unbilled" : "+ Set limit, billed and unbilled"}
        </button>
      )}
    </>
  );
}
