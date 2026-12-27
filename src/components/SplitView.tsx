"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { PeopleOverview, SharePaidResult, Transaction } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import styles from "./SplitForm.module.css";

// Who shares a split transaction and what each owes, read from the People list. "Cancel split" keeps the split for the record, stops counting it, and lets the bill be split again.
export default function SplitView({ item, onChanged, onClose }: { item: Transaction; onChanged: () => void; onClose: () => void }) {
  const { data, loading, error, reload } = useApi<PeopleOverview>(ENDPOINTS.people.list);
  const [asking, setAsking] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const split = data?.splits.find((one) => one.transactionId === item.id) ?? null;

  async function cancel() {
    if (!split || busy) return;
    setBusy(true);
    setFailed("");
    const result = await apiPost<boolean>(ENDPOINTS.people.splitCancel, { id: split.id });
    setBusy(false);
    if (!result.ok) {
      setFailed(result.error);
      return;
    }
    onChanged();
  }

  // The same call the People screen makes: it records what the person paid for this split.
  async function markPaid(personId: string) {
    if (!split || paying) return;
    setPaying(personId);
    setFailed("");
    const result = await apiPost<SharePaidResult>(ENDPOINTS.people.sharePaid, { splitId: split.id, personId });
    setPaying(null);
    if (!result.ok) {
      setFailed(result.error);
      return;
    }
    reload();
  }

  return (
    <div className={styles.form} role="region" aria-label="Split details">
      <p className={form.title}>Split · {formatMoney(item.amount)}</p>
      {loading ? <p className={styles.hint}>Loading the split…</p> : null}
      {!loading && error ? <p className={styles.hint} role="alert">{error}</p> : null}
      {!loading && !error && !split ? <p className={styles.hint}>This split was not found. It may have been cancelled; reload the list.</p> : null}
      {split ? (
        <>
          <p className={styles.note}>
            {split.mode === "equal" ? "Shared equally" : "Shared by amounts"}
            {split.tax > 0 ? ` · GST ${formatMoney(split.tax)} is shared in proportion to each part` : ""}
          </p>
          <ul className={styles.parts} aria-label="Who owes what">
            {split.shares.map((share) => (
              <li key={share.personId ?? "me"}>
                <span>
                  {share.name}
                  {share.personId ? <small className={share.paid ? styles.paid : styles.owes}>{share.paid ? "Paid" : "Owes"}</small> : null}
                </span>
                <b>{formatMoney(share.amount)}</b>
                {share.personId && !share.paid ? (
                  <button type="button" className={styles.markPaid} onClick={() => markPaid(share.personId as string)} disabled={paying !== null} aria-label={`Mark ${share.name} paid`}>
                    {paying === share.personId ? "Saving…" : "Got the money"}
                  </button>
                ) : null}
              </li>
            ))}
            <li className={styles.total}>
              <span>Others owe you</span>
              <b>{formatMoney(split.othersOwe)}</b>
            </li>
          </ul>
        </>
      ) : null}
      {failed ? <p className={styles.hint} role="alert">{failed}</p> : null}
      <div className={form.actions}>
        <span />
        <span className={form.buttons}>
          {split && !asking ? <button type="button" className={styles.cancelSplit} onClick={() => setAsking(true)}>Cancel split</button> : null}
          {asking ? (
            <>
              <button type="button" className={styles.cancelSplit} onClick={cancel} disabled={busy}>{busy ? "Cancelling…" : "Yes, cancel it"}</button>
              <button type="button" className={form.secondary} onClick={() => setAsking(false)} disabled={busy}>Keep</button>
            </>
          ) : (
            <button type="button" className={form.secondary} onClick={onClose}>Close</button>
          )}
        </span>
      </div>
    </div>
  );
}
