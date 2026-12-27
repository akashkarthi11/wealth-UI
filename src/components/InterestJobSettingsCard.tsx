"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { InterestJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

const pad = (value: number) => String(value).padStart(2, "0");
const clock = (hour: number, minute: number) => `${pad(hour)}:${pad(minute)}`;

// The nightly interest job: the interest of every account set up for it, for each day through yesterday, written to the ledger and the income entries. On or off and the start time (IST) are kept
// on the server and used at once; it also shows how the last run ended.
export default function InterestJobSettingsCard() {
  const { data, loading, error, reload } = useApi<InterestJobSettings>(ENDPOINTS.interestJob.get, {});
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState("02:00");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setTime(clock(data.runHour, data.runMinute));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the interest job settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The interest job settings could not be loaded."} onRetry={reload} /></div>;

  const valid = /^\d{2}:\d{2}$/.test(time);
  const changed = time !== clock(data.runHour, data.runMinute);

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<InterestJobSettings>(endpoint, body);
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
      const [hour, minute] = time.split(":").map(Number);
      void send(ENDPOINTS.interestJob.update, { enabled: data.enabled, runHour: hour, runMinute: minute }, "Saved. The interest job uses these settings now.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="interest-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Interest</b>
            <small>Every night: the interest of each account set up for it, through yesterday</small>
          </span>
          <span className={styles.value}>{data.enabled ? `At ${clock(data.runHour, data.runMinute)} IST` : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.interestJob.update} enabled={data.enabled} current={{ runHour: data.runHour, runMinute: data.runMinute }} onChanged={reload} />
      </div>
      <div id="interest-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="interest-job-time">
            <span className={pick.label}>Start time, IST (any time of the day; it always covers the days through yesterday)</span>
            <input id="interest-job-time" className={pick.input} type="time" value={time} onChange={(event) => { setTime(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>
            {data.lastRunAt ? `Last run ${formatStamp(data.lastRunAt)}: ${data.lastNote ?? ""}` : "No run since the server last started."} It runs once a day; a run already done today is not repeated.
          </p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.interestJob.reset, {}, "Back to the deployed settings.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
