"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { Account, AccountsOverview, BankImportResult } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import styles from "./StatementAccept.module.css";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "Saved 4 new · 1 already there · 1 to review": what accepting a statement did, one line.
function acceptText(result: BankImportResult): string {
  const mapped = (result.mapped ? ` · ${result.mapped} given the account` : "") + (result.filled ? ` · ${result.filled} already there, missing details filled in` : "");
  return `Saved ${result.stored} new · ${result.same + result.repeated} already there · ${result.review} to review${mapped}`;
}

const lastDigits = (account: Account) => (account.maskedIdentifier ?? "").replace(/[^0-9]/g, "").slice(-4);

// The account a statement most likely belongs to, from its name: the end of a masked card number (5280XXXXXXXXXX29) against the accounts' last digits, else a bank name in it
// (and "credit card" when it says so). Only a single match is suggested; the user can always pick another.
function suggest(label: string, accounts: Account[]): string {
  const text = label.toLowerCase();
  const masked = /[0-9x*]{8,}/i.exec(label);
  if (masked) {
    const tail = masked[0].replace(/[^0-9]/g, "").slice(-2);
    const hits = tail.length === 2 ? accounts.filter((account) => lastDigits(account).endsWith(tail)) : [];
    if (hits.length === 1) return hits[0].id;
  }
  let hits = accounts.filter((account) => account.bankName.toLowerCase().split(" ").some((word) => word.length > 2 && text.includes(word)));
  if (hits.length > 1) {
    const card = text.includes("credit card");
    const narrowed = hits.filter((account) => account.accountName.toLowerCase().includes("card") === card);
    if (narrowed.length > 0) hits = narrowed;
  }
  return hits.length === 1 ? hits[0].id : "";
}

// The Accept step of an opened statement: its transaction rows wait here, and accepting checks each one against the database, saves the new ones, skips the ones already there and sends a
// row with a problem to the Data quality review. A statement with no rows has nothing to accept. Used by the statement history and by the statements table on Data quality.
// cardPayments: the statement is a bank statement with payments to the holder's credit card; the card account chosen here gets the matching repayment for each.
export default function StatementAccept({ id, label = "", rowCount, acceptedAt, cardPayments = false, onDone }: { id: string; label?: string; rowCount: number; acceptedAt: string | null | undefined; cardPayments?: boolean; onDone: () => void }) {
  const accounts = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const choices: Account[] = (accounts.data?.banks ?? []).flatMap((bank) => bank.accounts);
  const [accountId, setAccountId] = useState("");
  const [cardAccountId, setCardAccountId] = useState("");
  const [touched, setTouched] = useState(false);
  const [cardTouched, setCardTouched] = useState(false);
  useEffect(() => {
    if (!touched && choices.length > 0) setAccountId(suggest(label, choices));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.data, label, touched]);
  useEffect(() => {
    if (cardPayments && !cardTouched && choices.length > 0) setCardAccountId(suggest(`${label.split(" ")[0]} credit card`, choices));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.data, label, cardPayments, cardTouched]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BankImportResult | null>(null);
  const [error, setError] = useState("");
  if (rowCount === 0) return <div className={styles.accept}><small>No rows found</small></div>;

  async function accept() {
    setBusy(true);
    setError("");
    const response = await apiPost<BankImportResult>(ENDPOINTS.gmail.statementAccept, { id, accountId: accountId || undefined, cardAccountId: cardPayments ? cardAccountId || undefined : undefined });
    setBusy(false);
    if (!response.ok || !response.data) {
      setError(response.error);
      return;
    }
    setResult(response.data);
    onDone();
  }

  return (
    <div className={styles.accept}>
      <small>{plural(rowCount, "row", "rows")}</small>
      {choices.length > 0 ? (
        <select className={styles.account} aria-label="Account of this statement" value={accountId} onChange={(event) => { setAccountId(event.target.value); setTouched(true); }} disabled={busy}>
          <option value="">Account: not set</option>
          {choices.map((account) => <option key={account.id} value={account.id}>{account.accountName}{lastDigits(account) ? ` ••${lastDigits(account)}` : ""}</option>)}
        </select>
      ) : null}
      {cardPayments && choices.length > 0 ? (
        <select className={styles.account} aria-label="Credit card that receives the payments" value={cardAccountId} onChange={(event) => { setCardAccountId(event.target.value); setCardTouched(true); }} disabled={busy}>
          <option value="">Credit card: not set</option>
          {choices.map((account) => <option key={account.id} value={account.id}>{account.accountName}{lastDigits(account) ? ` ••${lastDigits(account)}` : ""}</option>)}
        </select>
      ) : null}
      {acceptedAt ? <span className={styles.acceptedBadge}>Accepted {formatStamp(acceptedAt)}</span> : null}
      {acceptedAt && (accountId || (cardPayments && cardAccountId)) ?<button type="button" className={`${form.secondary} ${styles.acceptButton}`} onClick={accept} disabled={busy}>{busy ? "Applying…" : "Apply account"}</button> : null}
      {!acceptedAt ? <button type="button" className={`${form.primary} ${styles.acceptButton}`} onClick={accept} disabled={busy}>{busy ? "Accepting…" : "Accept"}</button> : null}
      {result ? (
        <p className={styles.result} role="status">
          {acceptText(result)}
          {result.review > 0 ? <> · <Link href="/data-quality" className={styles.resultLink}>Open Review</Link></> : null}
        </p>
      ) : null}
      {error ? <p className={form.error} role="alert">{error}</p> : null}
    </div>
  );
}
