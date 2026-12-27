"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Discover2Settings } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import styles from "./ConnectionCard.module.css";
import StateMessage from "./StateMessage";

// AI Discover 2's shortlist size: how many shares each scan researches. Kept on the server and used from the next scan.
export default function Discover2SettingsCard() {
  const { data, loading, error, reload } = useApi<Discover2Settings>(ENDPOINTS.discover2.settingsGet, {});
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState("30");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setSize(String(data.shortlistSize));
  }, [data]);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking AI Discover 2's settings…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "AI Discover 2's settings could not be loaded."} onRetry={reload} /></div>;

  const min = data.minShortlistSize;
  const max = data.maxShortlistSize;
  const value = Number(size);
  const valid = Number.isInteger(value) && value >= min && value <= max;
  const changed = size !== String(data.shortlistSize);

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<Discover2Settings>(endpoint, body);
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
      void send(ENDPOINTS.discover2.settingsUpdate, { shortlistSize: value }, "Saved. AI Discover 2 uses this from its next scan.");
    }
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="discover2-settings-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>AI Discover 2</b>
            <small>How many shares the scan researches</small>
          </span>
          <span className={styles.value}>{data.shortlistSize} shares</span>
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
      </div>
      <div id="discover2-settings-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <label htmlFor="discover2-shortlist">
            <span className={pick.label}>Shares researched ({min} to {max})</span>
            <input id="discover2-shortlist" className={pick.input} type="number" inputMode="numeric" min={min} max={max} step={1} value={size} onChange={(event) => { setSize(event.target.value); setMessage(null); }} />
          </label>
          <p className={styles.hintText}>Higher means a wider search but a longer scan; each share takes nine AI calls.</p>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span className={styles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.discover2.settingsReset, {}, "Back to the default of " + data.defaultShortlistSize + " shares.")} disabled={busy || !data.customised}>Reset to default</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid || !changed}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
