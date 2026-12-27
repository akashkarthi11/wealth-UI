"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { DiscoveryJobSettings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import StateMessage from "./StateMessage";

const MIN_DEBATES = 1;
const MAX_DEBATES = 300;

// AI Discover's daily debate cap: at most this many debates a day, so the search does not use up the AI model the held shares also need. Kept on the server and used at once.
export default function DiscoveryJobSettingsCard() {
  const { data, loading, error, reload } = useApi<DiscoveryJobSettings>(ENDPOINTS.discoveryJob.get, {});
  const [open, setOpen] = useState(false);
  const [debates, setDebates] = useState("8");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setDebates(String(data.maxDebatesPerDay));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking AI Discover's debate cap…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "AI Discover's debate cap could not be loaded."} onRetry={reload} /></div>;

  const value = Number(debates);
  const valid = Number.isInteger(value) && value >= MIN_DEBATES && value <= MAX_DEBATES;
  const changed = debates !== String(data.maxDebatesPerDay);

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<DiscoveryJobSettings>(endpoint, body);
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
      void send(ENDPOINTS.discoveryJob.update, { maxDebatesPerDay: value }, "Saved. AI Discover uses this cap from its next debate.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="discovery-job-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>AI Discover debate cap</b>
            <small>How many debates AI Discover runs per day while it searches for new ideas</small>
          </span>
          <span className={styles.value}>{data.maxDebatesPerDay} a day</span>
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
      </div>
      <div id="discovery-job-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="discovery-job-debates">
            <span className={pick.label}>Debates a day ({MIN_DEBATES} to {MAX_DEBATES})</span>
            <input id="discovery-job-debates" className={pick.input} type="number" inputMode="numeric" min={MIN_DEBATES} max={MAX_DEBATES} step={1} value={debates} onChange={(event) => { setDebates(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>Once the cap is reached for the day, AI Discover waits for the next day to start again.</p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.discoveryJob.reset, {}, "Back to the deployed cap.")} disabled={busy || !data.customised}>Use deployed settings</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
