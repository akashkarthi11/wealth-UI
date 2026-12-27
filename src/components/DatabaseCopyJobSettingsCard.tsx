"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { ConnectionInfo, DatabaseCopyJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import JobStatusChip from "./JobStatusChip";
import StateMessage from "./StateMessage";

// The standby database copy job: how often it runs is picked from a short list, IST. Each choice is kept on the server as the schedule it stands for and followed within a minute. Blank uses the schedule the BFF was deployed with (every hour).
const CHOICES: { label: string; cron: string }[] = [
  { label: "Every 5 minutes", cron: "0 */5 * * * *" },
  { label: "Every 15 minutes", cron: "0 */15 * * * *" },
  { label: "Every 30 minutes", cron: "0 */30 * * * *" },
  { label: "Every hour", cron: "0 7 * * * *" },
  { label: "Every 2 hours", cron: "0 7 */2 * * *" },
  { label: "Every 3 hours", cron: "0 7 */3 * * *" },
  { label: "Every 6 hours", cron: "0 7 */6 * * *" },
  { label: "Every 12 hours", cron: "0 7 */12 * * *" },
  { label: "Once a day at 03:00", cron: "0 0 3 * * *" },
];
// The choices name each standby by the host the server reports for it, so nothing here depends on which database service is used.
const hostName = (address?: string) => (address ? ` (${address.split(".")[0].split(":")[0]})` : "");
function targetChoices(standby: ConnectionInfo | null): { value: DatabaseCopyJobSettings["target"]; label: string }[] {
  const choices: { value: DatabaseCopyJobSettings["target"]; label: string }[] = [{ value: "both", label: "Both standbys" }];
  if (!standby || standby.url) choices.push({ value: "standby", label: `First standby only${hostName(standby?.url)}` });
  if (!standby || standby.secondUrl) choices.push({ value: "second", label: `Second standby only${hostName(standby?.secondUrl)}` });
  return choices;
}
const DEPLOYED = "Every hour (as deployed)";
const OTHER = "Another schedule (saved earlier)";

function labelOf(cron: string): string {
  const value = cron.trim();
  if (!value) return DEPLOYED;
  return CHOICES.find((choice) => choice.cron === value)?.label ?? OTHER;
}

export default function DatabaseCopyJobSettingsCard() {
  const { data, loading, error, reload } = useApi<DatabaseCopyJobSettings>(ENDPOINTS.databaseCopyJob.get, {});
  const standby = useApi<ConnectionInfo>(ENDPOINTS.environment.postgresStandby.get, {});
  const targets = targetChoices(standby.data);
  const [open, setOpen] = useState(false);
  const [cron, setCron] = useState("");
  const [target, setTarget] = useState<DatabaseCopyJobSettings["target"]>("both");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setCron(data.cron);
    setTarget(data.target ?? "both");
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the database copy job settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The database copy job settings could not be loaded."} onRetry={reload} /></div>;

  const changed = cron.trim() !== data.cron || target !== (data.target ?? "both");

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<DatabaseCopyJobSettings>(endpoint, body);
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
    if (changed && !busy) {
      void send(ENDPOINTS.databaseCopyJob.update, { enabled: data.enabled, cron: cron.trim(), target }, "Saved. The database copy follows this within a minute.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="database-copy-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Database copy</b>
            <small>Standby copy of the main database: {(targets.find((choice) => choice.value === (data.target ?? "both")) ?? targets[0]).label.toLowerCase()}</small>
          </span>
          <span className={styles.value}>{data.enabled ? labelOf(data.cron) : "Switched off"}</span>
          <JobStatusChip enabled={data.enabled} />
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <JobActiveSwitch endpoint={ENDPOINTS.databaseCopyJob.update} enabled={data.enabled} current={{ cron: data.cron, target: data.target ?? "both" }} onChanged={reload} />
      </div>
      <div id="database-copy-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="database-copy-job-every">
            <span className={pick.label}>How often (India time, IST)</span>
            <select id="database-copy-job-every" className={pick.input} value={cron.trim()} onChange={(event) => { setCron(event.target.value); setMessage(null); }}>
              <option value="">{DEPLOYED}</option>
              {data.cron && !CHOICES.some((choice) => choice.cron === data.cron.trim()) ? <option value={data.cron.trim()}>{OTHER}</option> : null}
              {CHOICES.map((choice) => <option key={choice.cron} value={choice.cron}>{choice.label}</option>)}
            </select>
          </label>
          <label htmlFor="database-copy-job-target">
            <span className={pick.label}>Copy into</span>
            <select id="database-copy-job-target" className={pick.input} value={target} onChange={(event) => { setTarget(event.target.value as DatabaseCopyJobSettings["target"]); setMessage(null); }}>
              {targets.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
            </select>
          </label>
          <p className={styles.hintText}>The job is checked once a minute, so a copy starts within a minute of its time. Hourly and longer copies run at 7 minutes past the hour.</p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.databaseCopyJob.reset, {}, "Back to the deployed schedule (every hour).")} disabled={busy || !data.customised}>Use deployed schedule</button>
              <button type="submit" className={styles.primary} disabled={busy || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
