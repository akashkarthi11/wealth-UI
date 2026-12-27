"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { ResearchJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

const MIN_HOURS = 1;
const MAX_HOURS = 24;

// The news research job: every few hours the AI agent searches Google News for every stock anyone holds and stores the fresh headlines as unverified evidence for the Stock Advisor.
// On or off and how often (hours) are kept on the server and used at once; it also shows how the last run ended.
export default function ResearchJobSettingsCard() {
  const { data, loading, error, reload } = useApi<ResearchJobSettings>(ENDPOINTS.researchJob.get, {});
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState("3");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setHours(String(data.intervalHours));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the news research settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The news research settings could not be loaded."} onRetry={reload} /></div>;

  const value = Number(hours);
  const valid = Number.isInteger(value) && value >= MIN_HOURS && value <= MAX_HOURS;
  const changed = hours !== String(data.intervalHours);

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ResearchJobSettings>(endpoint, body);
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
      void send(ENDPOINTS.researchJob.update, { enabled: data.enabled, intervalHours: value }, "Saved. The news research uses this interval from its next run.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="research-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>News research</b>
            <small>Google News headlines for every held stock, for the Stock Advisor (unverified)</small>
          </span>
          <span className={styles.value}>{data.enabled ? `Every ${data.intervalHours} ${data.intervalHours === 1 ? "hour" : "hours"}` : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.researchJob.update} enabled={data.enabled} current={{ intervalHours: data.intervalHours }} onChanged={reload} />
      </div>
      <div id="research-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="research-job-hours">
            <span className={pick.label}>How often, in hours ({MIN_HOURS} to {MAX_HOURS}); it runs on any day and at any hour</span>
            <input id="research-job-hours" className={pick.input} type="number" inputMode="numeric" min={MIN_HOURS} max={MAX_HOURS} step={1} value={hours} onChange={(event) => { setHours(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>
            {data.lastRunAt ? `Last run ${formatStamp(data.lastRunAt)}: ${data.lastNote ?? ""}` : "No run since the server last started."} A change of the interval takes effect after the current wait ends; a restart does not run it again early.
          </p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.researchJob.reset, {}, "Back to the deployed settings.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
