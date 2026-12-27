"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { JobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

// The intervals the server supports; an admin chooses which of them a user may pick.
const SUPPORTED = [1, 5, 10, 15, 30, 60];
const RUNS_MIN = 2;
const RUNS_MAX = 10;
const HOLIDAY_MIN = 10;
const HOLIDAY_MAX = 120;

const label = (minutes: number) => (minutes === 60 ? "1 hour" : minutes === 1 ? "1 minute" : `${minutes} minutes`);
const same = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => value === b[index]);

// The one timed fetch for every broker (Angel One for each saved login, Zerodha and Upstox for users signed in today): on or off, how often, and the holiday guard. Saved on the server and kept after a restart; used at once.
export default function JobSettingsCard() {
  const { data, loading, error, reload } = useApi<JobSettings>(ENDPOINTS.jobs.get, {});
  const [open, setOpen] = useState(false);
  const [allowed, setAllowed] = useState<number[]>(SUPPORTED);
  const [defaultMinutes, setDefaultMinutes] = useState(10);
  const [runs, setRuns] = useState("3");
  const [holidayMinutes, setHolidayMinutes] = useState("30");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setAllowed([...data.minutes].sort((a, b) => a - b));
    setDefaultMinutes(data.defaultMinutes);
    setRuns(String(data.holidayRuns));
    setHolidayMinutes(String(data.holidayMinutes));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the job settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The job settings could not be loaded."} onRetry={reload} /></div>;

  const runsNumber = Number(runs);
  const holidayNumber = Number(holidayMinutes);
  const valid = allowed.length > 0 && allowed.includes(defaultMinutes) && Number.isInteger(runsNumber) && runsNumber >= RUNS_MIN && runsNumber <= RUNS_MAX
    && Number.isInteger(holidayNumber) && holidayNumber >= HOLIDAY_MIN && holidayNumber <= HOLIDAY_MAX;
  const changed = defaultMinutes !== data.defaultMinutes || !same(allowed, [...data.minutes].sort((a, b) => a - b))
    || runsNumber !== data.holidayRuns || holidayNumber !== data.holidayMinutes;

  function toggle(minutes: number) {
    const next = allowed.includes(minutes) ? allowed.filter((one) => one !== minutes) : [...allowed, minutes].sort((a, b) => a - b);
    if (next.length === 0) return;
    setAllowed(next);
    if (!next.includes(defaultMinutes)) setDefaultMinutes(next.includes(10) ? 10 : next[0]);
    setMessage(null);
  }

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<JobSettings>(endpoint, body);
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
      void send(ENDPOINTS.jobs.update, { enabled: data.enabled, defaultMinutes, minutes: allowed, holidayRuns: runsNumber, holidayMinutes: holidayNumber }, "Saved. The broker fetch uses these settings now.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="job-settings-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Broker fetch</b>
            <small>Timed holdings fetch for Angel One, Zerodha and Upstox, weekdays 09:15 to 15:30 IST</small>
          </span>
          <span className={styles.value}>{data.enabled ? `Every ${label(data.defaultMinutes)} by default` : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.jobs.update} enabled={data.enabled} current={{ defaultMinutes: data.defaultMinutes, minutes: data.minutes, holidayRuns: data.holidayRuns, holidayMinutes: data.holidayMinutes }} onChanged={reload} />
      </div>
      <div id="job-settings-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <fieldset>
            <legend className={pick.label}>Intervals offered</legend>
            {SUPPORTED.map((minutes) => (
              <label key={minutes}>
                <input type="checkbox" checked={allowed.includes(minutes)} onChange={() => toggle(minutes)} /> {label(minutes)}
              </label>
            ))}
          </fieldset>
          <label htmlFor="job-default-interval">
            <span className={pick.label}>Fetch every (all brokers)</span>
            <select id="job-default-interval" className={pick.input} value={defaultMinutes} onChange={(event) => { setDefaultMinutes(Number(event.target.value)); setMessage(null); }}>
              {allowed.map((minutes) => <option key={minutes} value={minutes}>{label(minutes)}</option>)}
            </select>
          </label>
          <label htmlFor="job-holiday-runs">
            <span className={pick.label}>Holiday guard: identical runs ({RUNS_MIN} to {RUNS_MAX})</span>
            <input id="job-holiday-runs" className={pick.input} type="number" inputMode="numeric" min={RUNS_MIN} max={RUNS_MAX} value={runs} onChange={(event) => { setRuns(event.target.value); setMessage(null); }} />
          </label>
          <label htmlFor="job-holiday-minutes">
            <span className={pick.label}>Holiday guard: over how many minutes ({HOLIDAY_MIN} to {HOLIDAY_MAX})</span>
            <input id="job-holiday-minutes" className={pick.input} type="number" inputMode="numeric" min={HOLIDAY_MIN} max={HOLIDAY_MAX} value={holidayMinutes} onChange={(event) => { setHolidayMinutes(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>When a user&apos;s holdings are identical in that many runs over that many minutes, their fetch pauses for the rest of the day (a market holiday). It starts again the next weekday.</p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.jobs.reset, {}, "Back to the deployed settings.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
