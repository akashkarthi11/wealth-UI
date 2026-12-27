"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { messageFor } from "@/lib/errors";
import { formatStamp } from "@/lib/format";
import type { GmailStatementRow, GmailStatus, GmailSyncStatus, StatementHistoryRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import GmailAlerts from "./GmailAlerts";
import styles from "./GmailSync.module.css";
import StatementList from "./StatementList";
import StatementsReader from "./StatementsReader";
import { RetryForm } from "./StatementHistory";

const STEPS = ["Alerts read", "Statements opened", "Saved to Transactions", "Rows accepted"];
const POLL_MS = 3000;
const IDLE: GmailSyncStatus = { kind: null, stage: "idle", inProgress: false, note: null, startedAt: null, updatedAt: null, alerts: null, statements: null };
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const number = (value: number | null) => (value === null ? "—" : value.toLocaleString("en-IN"));

// A failed read's note is "alerts=6039 statements=6038" (what failed and its error code); anything else is shown as it is.
function failure(note: string | null): string {
  if (!note) return "The read did not finish. Read again.";
  const parts = Array.from(note.matchAll(/(alerts|statements)=(\d+)/g)).map((match) => `${match[1] === "alerts" ? "Alerts" : "Statements"}: ${messageFor(match[2])}`);
  return parts.length > 0 ? parts.join(" ") : note;
}

// The From Gmail tab: one Read everything button (alerts, then statements) with the four steps of a sync, the counts that matter, and what needs the user. A read runs in the background on the
// server, as long as it needs: this screen starts it and asks for its stage every few seconds, and a reloaded screen finds a read that is still running and shows it in progress.
export default function GmailSync({ status, onChanged }: { status: GmailStatus; onChanged: () => void }) {
  const [sync, setSync] = useState<GmailSyncStatus | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [version, setVersion] = useState(0);
  const [tick, setTick] = useState(0);
  const wasRunning = useRef(false);
  const list = useApi<GmailStatementRow[]>(ENDPOINTS.gmail.statementList);
  const history = useApi<StatementHistoryRow[]>(ENDPOINTS.gmail.statementHistory);
  const reloadLists = list.reload;
  const reloadHistory = history.reload;

  const changed = useCallback(() => {
    setVersion((now) => now + 1);
    onChanged();
  }, [onChanged]);

  const load = useCallback(async () => {
    const response = await apiPost<GmailSyncStatus>(ENDPOINTS.gmail.syncStatus);
    if (response.ok && response.data) setSync(response.data);
    else setSync((now) => now ?? IDLE);
    setTick((now) => now + 1);
  }, []);

  // The first look when the screen opens, and again every few seconds while a read is in progress.
  const inProgress = sync?.inProgress ?? false;
  useEffect(() => {
    if (sync === null) {
      void load();
      return;
    }
    if (!inProgress) return;
    const timer = setTimeout(() => void load(), POLL_MS);
    return () => clearTimeout(timer);
  }, [sync, inProgress, tick, load]);

  // A read that was running and is not any more: what it saved changes the lists and the status.
  useEffect(() => {
    if (inProgress) {
      wasRunning.current = true;
    } else if (wasRunning.current) {
      wasRunning.current = false;
      changed();
    }
  }, [inProgress, changed]);

  // Something changed (a read finished, a statement was accepted or retried): this screen's own lists load again.
  useEffect(() => {
    if (version === 0) return;
    reloadLists();
    reloadHistory();
  }, [version, reloadLists, reloadHistory]);

  async function start(kind: "alerts" | "statements" | "all") {
    setStarting(true);
    setError("");
    const response = await apiPost<GmailSyncStatus>(ENDPOINTS.gmail.syncStart, { kind });
    setStarting(false);
    if (!response.ok || !response.data) {
      setError(response.error);
      return;
    }
    setSync(response.data);
  }

  const kind = sync?.kind ?? null;
  const readingAlerts = inProgress && (sync?.stage === "reading_alerts" || sync?.stage === "queued") && kind !== "statements";
  const readingStatements = inProgress && sync?.stage === "reading_statements";
  const busy = inProgress || starting;
  const alerts = sync?.alerts ?? null;
  const statements = sync?.statements ?? null;
  const failed = sync?.stage === "failed";

  const rows = list.data ?? [];
  const waitingRows = rows.filter((row) => !row.acceptedAt && (row.rowCount ?? 0) > 0);
  const waiting = waitingRows.reduce((sum, row) => sum + (row.rowCount ?? 0), 0);
  const unread = alerts?.unread ?? status.lastUnread ?? [];
  const locked = (history.data ?? []).filter((row) => row.status === "locked");
  const lockedCount = statements ? statements.locked : history.data ? locked.length : status.lastStatementsLocked;

  const done = [
    alerts !== null,
    statements !== null,
    alerts !== null && (statements !== null || !status.statementPasswordsSet),
    list.data !== null && rows.some((row) => (row.rowCount ?? 0) > 0) && waiting === 0,
  ];
  const doneCount = done.filter(Boolean).length;
  const current = readingAlerts ? 0 : readingStatements ? 1 : -1;

  const lastRead = status.checkedAt ? `Last read ${formatStamp(status.checkedAt)}` : "Not read yet";
  let message: string;
  if (starting || sync?.stage === "queued") message = "Starting the read…";
  else if (readingAlerts) message = "Reading your bank alerts…";
  else if (readingStatements) message = "Reading your statements… this can take a while. You can leave this page; the read keeps going.";
  else if (failed) message = failure(sync?.note ?? null);
  else if (alerts === null && statements === null) message = "Press Read everything to read your alerts and then your statements.";
  else message = `${doneCount} of ${STEPS.length} steps done${waiting > 0 ? ` — ${plural(waiting, "statement row still waits", "statement rows still wait")} for your Accept.` : "."}`;

  return (
    <div className={styles.wrap}>
      <section className={styles.hero} aria-label="Sync Gmail">
        <div className={styles.heroTop}>
          <div>
            <h3 className={styles.title}>Sync Gmail</h3>
            <p className={styles.sub}>{[inProgress && sync?.startedAt ? `Started ${formatStamp(sync.startedAt)}` : lastRead, status.email].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" className={`${cardStyles.primary} ${styles.main}`} onClick={() => void start(status.statementPasswordsSet ? "all" : "alerts")} disabled={busy}>{busy ? "Reading…" : "Read everything"}</button>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((label, index) => (
            <li key={label} className={`${done[index] ? styles.on : ""} ${current === index ? styles.now : ""}`} aria-current={current === index ? "step" : undefined}>{label}</li>
          ))}
        </ol>
        <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={doneCount} aria-label="Steps done"><i style={{ width: `${(doneCount / STEPS.length) * 100}%` }} /></div>
        <p className={`${styles.message} ${failed && !busy ? styles.failed : ""}`} role="status">{message}</p>
        {error ? <p className={cardStyles.error} role="status">{error}</p> : null}
        {status.statementPasswordsSet ? null : (
          <p className={styles.message}>Statements need your credentials: <Link href="/my-connections" className={styles.link}>save them in My connections</Link>.</p>
        )}
        <div className={styles.only}>
          <button type="button" className={cardStyles.secondary} onClick={() => void start("alerts")} disabled={busy}>Alerts only</button>
          <button type="button" className={cardStyles.secondary} onClick={() => void start("statements")} disabled={busy || !status.statementPasswordsSet}>Statements only</button>
        </div>
      </section>

      <div className={styles.tiles}>
        <div className={styles.tile}><small>Alerts read</small><b>{number(alerts ? alerts.read : null)}</b></div>
        <div className={`${styles.tile} ${alerts ? styles.good : ""}`}><small>Saved</small><b>{number(alerts ? alerts.added : null)}</b></div>
        <div className={`${styles.tile} ${waiting > 0 ? styles.warn : ""}`}><small>Rows waiting</small><b>{list.data ? number(waiting) : "—"}</b></div>
        <div className={`${styles.tile} ${lockedCount > 0 ? styles.bad : ""}`}><small>Locked</small><b>{number(lockedCount)}</b></div>
      </div>

      <section className={styles.needs} aria-label="Needs you">
        <h4>Needs you</h4>
        <ul>
          {waiting > 0 ? (
            <li>
              <span><b>{plural(waiting, "row", "rows")}</b> from {plural(waitingRows.length, "statement", "statements")} wait for Accept</span>
              <Link href="/transactions/statements" className={`${cardStyles.primary} ${styles.linkButton}`}>Open Statement history</Link>
            </li>
          ) : null}
          {locked.map((row) => (
            <li key={row.id}>
              <span><b>{row.name.replace(/_/g, " ")}</b> is locked — a different password?</span>
              <RetryForm row={row} onDone={changed} />
            </li>
          ))}
          {unread.length > 0 ? (
            <li>
              <span><b>{plural(unread.length, "bank mail was", "bank mails were")}</b> not turned into a transaction: {unread.join(" · ")}. Add the transaction by hand, or send the wording so the reader can learn it.</span>
            </li>
          ) : null}
          {waiting === 0 && locked.length === 0 && unread.length === 0 ? <li><span className={styles.sub}>{list.loading && !list.data ? "Checking…" : "Nothing needs you right now."}</span></li> : null}
        </ul>
      </section>

      {rows.length > 0 ? <StatementList rows={rows} onAccepted={changed} /> : null}

      <details className={styles.details}>
        <summary>Details: what each read found and the balances seen</summary>
        <div className={styles.cards}>
          <GmailAlerts result={alerts} busy={busy} onRead={() => void start("alerts")} lastBalances={status.lastBalances} lastBalancesAt={status.lastBalancesAt} hideReviewLink />
          <StatementsReader result={statements} busy={busy} onRead={() => void start("statements")} version={version} passwordsSet={status.statementPasswordsSet} lastFigures={status.lastFigures} lastFiguresAt={status.lastFiguresAt} lastLocked={status.lastStatementsLocked} onChanged={changed} />
        </div>
      </details>
    </div>
  );
}
