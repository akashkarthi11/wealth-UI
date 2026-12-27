"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { PossibleRepayment, RepaymentDecideResult } from "@/lib/types";

import Panel from "./Panel";
import styles from "./PeoplePanel.module.css";

function Row({ item, onChanged }: { item: PossibleRepayment; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function answer(repayment: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<RepaymentDecideResult>(ENDPOINTS.people.repaymentDecide, { transactionId: item.transactionId, personId: item.personId, repayment });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChanged();
  }

  return (
    <div className={styles.plain} style={{ flexWrap: "wrap" }}>
      <span>
        {item.personName}
        <small>{[formatDay(item.day), `owes ${formatMoney(item.owed)}`, item.amount > item.owed ? "more than they owe" : ""].filter(Boolean).join(" · ")}</small>
        <small>{item.description}</small>
      </span>
      <b>{formatMoney(item.amount)}</b>
      <div className={styles.requestActions}>
        <button type="button" className={styles.cancelButton} onClick={() => answer(false)} disabled={busy}>No</button>
        <button type="button" className={styles.addButton} onClick={() => answer(true)} disabled={busy}>{busy ? "Saving…" : "Yes, repayment"}</button>
      </div>
      {error ? <p className={styles.rowError} role="alert">{error}</p> : null}
    </div>
  );
}

// Money that came in from someone in Lend who owes you: is it a repayment? Yes adds a paid-back line linked to the transaction (it is then not counted as income); No is remembered and not asked again.
export default function PossibleRepayments({ items, onChanged }: { items: PossibleRepayment[]; onChanged: () => void }) {
  if (items.length === 0) return null;
  return (
    <Panel title="Is this a repayment?" hint="Money that came in from people who owe you. Say Yes to take it off what they owe.">
      {items.map((item) => (
        <Row key={item.transactionId} item={item} onChanged={onChanged} />
      ))}
    </Panel>
  );
}
