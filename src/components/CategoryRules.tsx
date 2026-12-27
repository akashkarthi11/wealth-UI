"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { CategoryRuleList } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./Category.module.css";

// How a rule reads: money paid to a payee, or money received from one.
const DIRECTION: Record<string, string> = { expense: "Paid to", investment: "Paid to", liability: "Paid to", income: "Received from", transfer: "Transfer with", own_payment: "Own payment with" };
const SEARCH_FROM = 8;

// The rules made when a category was changed: this payee gets this category on every new transaction. Removing one changes no transaction.
function Rules() {
  const { data, loading, error, reload } = useApi<CategoryRuleList>(ENDPOINTS.transactions.categoryRules);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const [find, setFind] = useState("");

  async function remove(id: string) {
    setBusy(id);
    setFailed("");
    const result = await apiPost<boolean>(ENDPOINTS.transactions.categoryRuleDelete, { id });
    setBusy("");
    if (!result.ok) {
      setFailed(result.error);
      return;
    }
    reload();
  }

  if (loading && !data) return <p className={styles.hint}>Loading the rules…</p>;
  if (error && !data) return <p className={styles.error} role="alert">{error}</p>;
  const rules = data?.rules ?? [];
  const wanted = find.trim().toLowerCase();
  const shown = wanted ? rules.filter((rule) => rule.payee.toLowerCase().includes(wanted) || rule.category.toLowerCase().includes(wanted)) : rules;
  return (
    <div className={styles.rulesBody}>
      <p className={styles.hint}>
        {rules.length === 0
          ? "No rules yet. Change a transaction’s category and keep “Use it for every payment to …” ticked."
          : `${rules.length} ${rules.length === 1 ? "rule" : "rules"}. Each gives its category to every new transaction of that payee. Removing a rule changes no transaction.`}
      </p>
      {rules.length >= SEARCH_FROM ? (
        <input className={styles.find} type="search" placeholder="Find a payee or category" aria-label="Find a rule" autoComplete="off" maxLength={60} value={find} onChange={(event) => setFind(event.target.value)} />
      ) : null}
      {failed ? <p className={styles.error} role="alert">{failed}</p> : null}
      {wanted && shown.length === 0 ? <p className={styles.hint}>No rule matches “{find.trim()}”.</p> : null}
      <ul className={styles.ruleList}>
        {shown.map((rule) => (
          <li key={rule.id} className={styles.rule}>
            <span className={styles.ruleText}>
              <b>{rule.category}</b>
              <small>{DIRECTION[rule.kind] ?? "For"} {rule.payee}</small>
            </span>
            <button type="button" className={styles.manage} onClick={() => void remove(rule.id)} disabled={busy === rule.id}>{busy === rule.id ? "Removing…" : "Remove"}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A closed line that opens the list; nothing is asked of the server until it is opened.
export default function CategoryRules() {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.rules}>
      <button type="button" className={styles.fold} onClick={() => setOpen((now) => !now)} aria-expanded={open}>{open ? "Hide category rules" : "Category rules"}</button>
      {open ? <Rules /> : null}
    </div>
  );
}
