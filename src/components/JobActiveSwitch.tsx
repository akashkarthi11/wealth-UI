"use client";

import { useState } from "react";

import { useJobsStopped } from "@/lib/allJobs";
import { apiPost } from "@/lib/api";

import styles from "./ConnectionCard.module.css";
import ConfirmDialog from "./ConfirmDialog";

// The Active / Inactive switch of a job, on the card's row like the one on Redis and Kafka. A press saves at once: it sends the job's current settings with only "enabled" changed.
// Inactive: the BSS starts nothing for this job (the servers keep running; nothing is fetched or read until it is switched on again).
export default function JobActiveSwitch({ endpoint, enabled, current, onChanged, all = false }: { endpoint: string; enabled: boolean; current: Record<string, unknown>; onChanged: () => void; all?: boolean }) {
  const stopped = useJobsStopped() && !all;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function toggle() {
    const turnOn = !enabled;
    setAsking(false);
    setBusy(true);
    setMessage(null);
    const result = await apiPost<unknown>(endpoint, { ...current, enabled: turnOn });
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: turnOn ? (all ? "Active: the jobs run again, each as its own switch says." : "Active: the job runs again.") : (all ? "Inactive: no job starts anything until this is switched on." : "Inactive: the job starts nothing until it is switched on.") } : { ok: false, text: result.error });
    onChanged();
  }

  return (
    <>
      <div className={styles.switchCell}>
        <button
          type="button"
          role="switch"
          aria-checked={enabled && !stopped}
          aria-label={enabled ? "Active. Turn off" : "Inactive. Turn on"}
          className={`${styles.switch} ${enabled && !stopped ? styles.switchOn : ""}`}
          onClick={() => (enabled ? setAsking(true) : void toggle())}
          disabled={busy || stopped}
          title={stopped ? "Stopped by the All jobs switch. Switch All jobs on first." : "Turns this job on or off at once. The setting is kept after a restart."}
        >
          <span className={styles.track} aria-hidden="true"><i className={styles.thumb} /></span>
          <span className={styles.switchText}>{busy ? "Saving…" : stopped ? "Stopped" : enabled ? "Active" : "Inactive"}</span>
        </button>
      </div>
      {asking ? (
        <ConfirmDialog title={all ? "Turn off all jobs?" : "Turn off this job?"} confirmLabel="Turn off" danger onConfirm={() => void toggle()} onCancel={() => setAsking(false)}>
          <p>{all ? "No job starts anything until this is switched on again: nothing is fetched, read or calculated. Each job keeps its own switch." : "The job starts nothing until it is switched on again: nothing is fetched or read."}</p>
          <p>This stays off after a restart.</p>
        </ConfirmDialog>
      ) : null}
      {message ? <span className={`${styles.switchMessage} ${message.ok ? styles.ok : styles.error}`} role="status">{message.text}</span> : null}
    </>
  );
}
