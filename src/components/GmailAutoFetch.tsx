"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { GmailStatus } from "@/lib/types";

import pick from "./AddAccountForm.module.css";
import cardStyles from "./ConnectionCard.module.css";
import cardBodyStyles from "./GmailCard.module.css";
import { ChevronIcon } from "./icons";
import styles from "./StatementPasswords.module.css";

const intervalLabel = (minutes: number) => (minutes === 60 ? "Every hour" : `Every ${minutes} minutes`);

// The user's own switch for the timed read, as a row that opens on a tap (like Credentials): with it on, the app reads the user's bank alert mails and statements by itself at the interval they pick
// (from the ones an admin allows). The reading is the same as the buttons on To review; nothing is added to a balance. Closed, the row shows whether it is on and how often.
export default function GmailAutoFetch({ status, onChanged }: { status: GmailStatus; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState<boolean | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [statementMinutes, setStatementMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const shownOn = on ?? status.autoFetch;
  const shownMinutes = minutes ?? status.intervalMinutes;
  const shownStatementMinutes = statementMinutes ?? status.statementIntervalMinutes;
  const changed = shownOn !== status.autoFetch || shownMinutes !== status.intervalMinutes || shownStatementMinutes !== status.statementIntervalMinutes;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || busy) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailStatus>(ENDPOINTS.gmail.autoSave, { autoFetch: shownOn, intervalMinutes: shownMinutes, statementIntervalMinutes: shownStatementMinutes });
    setBusy(false);
    if (result.ok) {
      setOn(null);
      setMinutes(null);
      setStatementMinutes(null);
      setMessage({ ok: true, text: shownOn ? "Saved. Your mail is read by itself now." : "Saved. Your mail is not read by itself." });
      onChanged();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  return (
    <div className={styles.block}>
      <button type="button" className={styles.toggle} onClick={() => setOpen((now) => !now)} aria-expanded={open} aria-controls="gmail-auto-fetch">
        <span className={styles.title}>Read my mail by itself</span>
        <span className={styles.end}>
          <span className={`${cardBodyStyles.badge} ${status.autoFetch ? cardBodyStyles.up : ""}`}>{status.autoFetch ? `On · alerts ${intervalLabel(status.intervalMinutes).toLowerCase()} · statements ${intervalLabel(status.statementIntervalMinutes).toLowerCase()}` : "Off"}</span>
          <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
        </span>
      </button>
      {open ? (
        <form id="gmail-auto-fetch" className={styles.body} onSubmit={save} noValidate>
          <p className={styles.note}>Bank alerts and statements, each at the interval you pick. The same reading as the buttons on To review.</p>
          <label>
            <input type="checkbox" checked={shownOn} onChange={(event) => { setOn(event.target.checked); setMessage(null); }} /> Read my Gmail automatically
          </label>
          <label htmlFor="gmail-interval">
            <span className={pick.label}>How often: bank alerts</span>
            <select id="gmail-interval" className={pick.input} value={shownMinutes} disabled={!shownOn} onChange={(event) => { setMinutes(Number(event.target.value)); setMessage(null); }}>
              {status.intervalOptions.map((item) => <option key={item} value={item}>{intervalLabel(item)}</option>)}
            </select>
          </label>
          <label htmlFor="gmail-statement-interval">
            <span className={pick.label}>How often: statements</span>
            <select id="gmail-statement-interval" className={pick.input} value={shownStatementMinutes} disabled={!shownOn} onChange={(event) => { setStatementMinutes(Number(event.target.value)); setMessage(null); }}>
              {status.statementIntervalOptions.map((item) => <option key={item} value={item}>{intervalLabel(item)}</option>)}
            </select>
          </label>
          {status.jobOn ? null : <p className={cardStyles.hintText}>An admin has switched the timed read off, so nothing is read automatically for now. Read by hand in To review.</p>}
          <div className={cardBodyStyles.actions}>
            {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <button type="submit" className={cardStyles.primary} disabled={busy || !changed}>{busy ? "Saving…" : "Save"}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
