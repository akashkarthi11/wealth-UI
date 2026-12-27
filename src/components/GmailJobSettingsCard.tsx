"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { GmailJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

// The intervals the server supports; an admin chooses which of them a user may pick.
const SUPPORTED = [5, 15, 30, 60];

const label = (minutes: number) => (minutes === 60 ? "1 hour" : `${minutes} minutes`);
const same = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => value === b[index]);

// The Gmail timed read (bank alerts and statements, all day): on or off, the intervals a user may pick, and the one they start with. Saved on the server and kept after a restart; used at once.
export default function GmailJobSettingsCard() {
  const { data, loading, error, reload } = useApi<GmailJobSettings>(ENDPOINTS.gmailJobs.get, {});
  const [open, setOpen] = useState(false);
  const [allowed, setAllowed] = useState<number[]>(SUPPORTED);
  const [defaultMinutes, setDefaultMinutes] = useState(15);
  const [statementAllowed, setStatementAllowed] = useState<number[]>(SUPPORTED);
  const [statementDefault, setStatementDefault] = useState(15);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setAllowed([...data.minutes].sort((a, b) => a - b));
    setDefaultMinutes(data.defaultMinutes);
    setStatementAllowed([...(data.statementMinutes ?? data.minutes)].sort((a, b) => a - b));
    setStatementDefault(data.statementDefaultMinutes ?? data.defaultMinutes);
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the Gmail job settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The Gmail job settings could not be loaded."} onRetry={reload} /></div>;

  const savedStatementMinutes = [...(data.statementMinutes ?? data.minutes)].sort((a, b) => a - b);
  const savedStatementDefault = data.statementDefaultMinutes ?? data.defaultMinutes;
  const valid = allowed.length > 0 && allowed.includes(defaultMinutes) && statementAllowed.length > 0 && statementAllowed.includes(statementDefault);
  const changed = defaultMinutes !== data.defaultMinutes || !same(allowed, [...data.minutes].sort((a, b) => a - b))
    || statementDefault !== savedStatementDefault || !same(statementAllowed, savedStatementMinutes);

  function toggle(minutes: number) {
    const next = allowed.includes(minutes) ? allowed.filter((one) => one !== minutes) : [...allowed, minutes].sort((a, b) => a - b);
    if (next.length === 0) return;
    setAllowed(next);
    if (!next.includes(defaultMinutes)) setDefaultMinutes(next.includes(15) ? 15 : next[0]);
    setMessage(null);
  }

  function toggleStatement(minutes: number) {
    const next = statementAllowed.includes(minutes) ? statementAllowed.filter((one) => one !== minutes) : [...statementAllowed, minutes].sort((a, b) => a - b);
    if (next.length === 0) return;
    setStatementAllowed(next);
    if (!next.includes(statementDefault)) setStatementDefault(next.includes(15) ? 15 : next[0]);
    setMessage(null);
  }

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailJobSettings>(endpoint, body);
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: done });
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (valid && changed && !busy) {
      void send(ENDPOINTS.gmailJobs.update, { enabled: data.enabled, defaultMinutes, minutes: allowed, statementDefaultMinutes: statementDefault, statementMinutes: statementAllowed }, "Saved. The Gmail timed read uses these settings now.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="gmail-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Gmail read</b>
            <small>Timed read of bank alerts and statements, each on its own interval, all day</small>
          </span>
          <span className={styles.value}>{data.enabled ? `Alerts every ${label(data.defaultMinutes)}, statements every ${label(savedStatementDefault)} by default` : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.gmailJobs.update} enabled={data.enabled} current={{ defaultMinutes: data.defaultMinutes, minutes: data.minutes, statementDefaultMinutes: savedStatementDefault, statementMinutes: savedStatementMinutes }} onChanged={reload} />
      </div>
      <div id="gmail-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <fieldset>
            <legend className={pick.label}>Bank alerts: intervals a user may pick</legend>
            {SUPPORTED.map((minutes) => (
              <label key={minutes}>
                <input type="checkbox" checked={allowed.includes(minutes)} onChange={() => toggle(minutes)} /> {label(minutes)}
              </label>
            ))}
          </fieldset>
          <label htmlFor="gmail-job-default">
            <span className={pick.label}>Bank alerts: interval a user starts with</span>
            <select id="gmail-job-default" className={pick.input} value={defaultMinutes} onChange={(event) => { setDefaultMinutes(Number(event.target.value)); setMessage(null); }}>
              {allowed.map((minutes) => <option key={minutes} value={minutes}>{label(minutes)}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className={pick.label}>Statements: intervals a user may pick</legend>
            {SUPPORTED.map((minutes) => (
              <label key={minutes}>
                <input type="checkbox" checked={statementAllowed.includes(minutes)} onChange={() => toggleStatement(minutes)} /> {label(minutes)}
              </label>
            ))}
          </fieldset>
          <label htmlFor="gmail-job-statement-default">
            <span className={pick.label}>Statements: interval a user starts with</span>
            <select id="gmail-job-statement-default" className={pick.input} value={statementDefault} onChange={(event) => { setStatementDefault(Number(event.target.value)); setMessage(null); }}>
              {statementAllowed.map((minutes) => <option key={minutes} value={minutes}>{label(minutes)}</option>)}
            </select>
          </label>
          <p className={styles.hintText}>Only users who switched it on in Connections &gt; Gmail are read. Bank alerts and statements each run on their own interval (when both are due they are read together), so a short interval costs more; a read still running is never started twice.</p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.gmailJobs.reset, {}, "Back to the deployed settings.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
