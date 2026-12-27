"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { EvidenceJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

// The earliest and latest start time the server accepts: after the market closes, so a half-finished day is never stored.
const EARLIEST = "16:00";
const LATEST = "23:59";

const pad = (value: number) => String(value).padStart(2, "0");
const clock = (hour: number, minute: number) => `${pad(hour)}:${pad(minute)}`;

// The daily stock evidence job (weekdays): the Angel One price history of every held share, then the evidence collection (NSE statements, announcements, technical figures). On or off and the start
// time (IST) are kept on the server and used at once; it also shows how the last run ended.
export default function EvidenceJobSettingsCard() {
  const { data, loading, error, reload } = useApi<EvidenceJobSettings>(ENDPOINTS.evidenceJob.get, {});
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState("17:00");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setTime(clock(data.runHour, data.runMinute));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the evidence job settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The evidence job settings could not be loaded."} onRetry={reload} /></div>;

  const valid = /^\d{2}:\d{2}$/.test(time) && time >= EARLIEST && time <= LATEST;
  const changed = time !== clock(data.runHour, data.runMinute);

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<EvidenceJobSettings>(endpoint, body);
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
      void send(ENDPOINTS.evidenceJob.update, { enabled: data.enabled, runHour: hour, runMinute: minute }, "Saved. The evidence job uses these settings now.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="evidence-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Stock evidence</b>
            <small>Daily, weekdays: price history, then statements, announcements and technical figures</small>
          </span>
          <span className={styles.value}>{data.enabled ? `At ${clock(data.runHour, data.runMinute)} IST` : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.evidenceJob.update} enabled={data.enabled} current={{ runHour: data.runHour, runMinute: data.runMinute }} onChanged={reload} />
      </div>
      <div id="evidence-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="evidence-job-time">
            <span className={pick.label}>Start time, IST ({EARLIEST} to {LATEST}, after the market closes)</span>
            <input id="evidence-job-time" className={pick.input} type="time" min={EARLIEST} max={LATEST} value={time} onChange={(event) => { setTime(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>
            {data.lastRunAt ? `Last run ${formatStamp(data.lastRunAt)}: ${data.lastNote ?? ""}` : "No run since the server last started."} It uses the Angel One login of the admin who saved the connection in Connections &gt; Common.
          </p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.evidenceJob.reset, {}, "Back to the deployed settings.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
