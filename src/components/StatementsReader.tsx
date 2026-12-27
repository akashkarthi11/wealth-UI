"use client";

import Link from "next/link";
import { useEffect } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { GmailStatementResult, GmailStatementRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import alertStyles from "./GmailAlerts.module.css";
import ResultChips from "./ResultChips";
import StateMessage from "./StateMessage";
import styles from "./StatementsReader.module.css";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "Found 3 statement mails: 2 opened, 1 still locked." The transaction rows are not saved by a read: they wait for the user's Accept (see the line under the summary).
function summary(result: GmailStatementResult): string {
  if (result.read === 0) return "No statement mails in the last 6 months.";
  const failed = (result.failed ?? 0) > 0 ? ` ${plural(result.failed ?? 0, "mail", "mails")} could not be read just now: tap Read statements again.` : "";
  return `Found ${plural(result.read, "statement mail", "statement mails")}: ${result.opened} opened, ${result.locked} still locked.${failed}`;
}

const aiNote = (result: GmailStatementResult): string =>
  (result.aiStatements ?? 0) > 0 ? `${plural(result.aiStatements ?? 0, "statement", "statements")} with no known layout read by AI (personal details hidden first); check their rows before you accept.` : "";

// What the last read of the user's statement PDFs found (the read runs in the background, with the credentials saved in My connections) and the statements as a table with a column per label;
// the transaction rows wait for Accept. The figures are for reference and are never added to an account balance. version changes when a read finishes, so the lists load again.
export default function StatementsReader({ result, busy, error: readError, onRead, version = 0, passwordsSet, lastFigures = [], lastFiguresAt = null }: {
  result: GmailStatementResult | null;
  busy: boolean;
  error?: string;
  onRead: () => void;
  version?: number;
  passwordsSet: boolean;
  lastFigures?: string[];
  lastFiguresAt?: string | null;
  lastLocked?: number;
  onChanged?: () => void;
}) {
  const list = useApi<GmailStatementRow[]>(ENDPOINTS.gmail.statementList);
  const reloadList = list.reload;
  useEffect(() => {
    if (version === 0) return;
    reloadList();
  }, [version, reloadList]);

  // What this read found, or what the last read kept (saved with the connection, so it is here next time).
  const figures = result ? result.figures ?? [] : lastFigures;
  const rows = list.data ?? [];
  return (
    <>
    <section className={alertStyles.alerts} aria-label="Statements">
      <div className={alertStyles.head}>
        <h3>Statements</h3>
        <button type="button" className={`${cardStyles.primary} ${alertStyles.read}`} onClick={onRead} disabled={busy || !passwordsSet}>{busy ? "Reading…" : "Read statements"}</button>
      </div>
      <p className={alertStyles.hint}>Rows are saved to Transactions only after you accept a statement.</p>
      {passwordsSet ? null : <p className={alertStyles.hint}>Save your credentials in <Link href="/my-connections" className={styles.link}>My connections</Link> first.</p>}
      {readError ? <p className={cardStyles.error} role="status">{readError}</p> : null}
      {result && result.read === 0 ? <p className={cardStyles.ok} role="status">{summary(result)}</p> : null}
      {result && result.read > 0 ? (
        <ResultChips
          summary={summary(result)}
          items={[
            { label: "mails", value: result.read },
            { label: "opened", value: result.opened, tone: "good" },
            { label: "locked", value: result.locked, tone: result.locked > 0 ? "bad" : undefined },
          ]}
        />
      ) : null}
      {result && aiNote(result) ? <p className={styles.locked} role="status">{aiNote(result)}</p> : null}
      {result && (result.rows ?? 0) > 0 ? (
        <p className={cardStyles.ok} role="status">
          {plural(result.rows ?? 0, "transaction row is", "transaction rows are")} waiting for your Accept. <Link href="/transactions/statements" className={styles.link}>Accept them in Statement history</Link>
        </p>
      ) : null}
      {list.loading && !list.data ? <StateMessage kind="loading" text="Loading your statements…" /> : null}
      {!list.loading && list.error && !list.data ? <StateMessage kind="error" text={list.error} onRetry={list.reload} /> : null}
      {!list.loading && !list.error && rows.length === 0 && figures.length === 0 ? <StateMessage kind="empty" text="No statements read yet. Tap Read statements." /> : null}
      {rows.length === 0 && figures.length > 0 ? (
        <div className={alertStyles.balances}>
          <b>Figures seen in statements{!result && lastFiguresAt ? ` · read ${formatStamp(lastFiguresAt)}` : ""}</b>
          <small>Kept for next time. For reference only: not added to your account balances.</small>
          <ul className={styles.figures}>
            {figures.map((line, index) => (
              <li key={`${index}-${line}`}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
    </>
  );
}
