"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { canRemind, openReminder, type Channel } from "@/lib/reminders";
import type { Person, ReminderResult } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import styles from "./RemindAll.module.css";

const OUTCOME_TEXT: Record<string, string> = {
  already_today: "already emailed today",
  no_email: "no email saved",
  failed: "could not be sent",
  limit: "left for the next run",
};

// Reminders for everyone who owes money. Email goes out in one tap (the server sends it, one a day per person). WhatsApp and SMS cannot be sent for you: the queue opens one chat at a time with the
// message typed, you press Send there, then come back for the next.
export default function RemindAll({ people, emailReminders, onChanged }: { people: Person[]; emailReminders: boolean; onChanged: () => void }) {
  const owing = people.filter(canRemind);
  const withMobile = owing.filter((person) => person.mobile);
  const withEmail = owing.filter((person) => person.email);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [next, setNext] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<string[]>([]);

  const current = withMobile[next];
  const label = channel === "whatsapp" ? "WhatsApp" : "SMS";

  function pick(value: Channel) {
    setChannel(value);
    setNext(0);
  }

  function openCurrent() {
    if (!current) return;
    openReminder(channel, current);
    setNext(next + 1);
  }

  async function emailAll() {
    if (busy) return;
    setBusy(true);
    setError("");
    setSummary([]);
    const result = await apiPost<ReminderResult>(ENDPOINTS.people.reminderEmail, {});
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    if (!result.data.configured) {
      setError("Email reminders are not set up on the server yet.");
      return;
    }
    const lines = [`${result.data.sent} ${result.data.sent === 1 ? "email" : "emails"} sent.`];
    const skipped = new Map<string, string[]>();
    for (const outcome of result.data.outcomes) {
      if (outcome.status === "sent") continue;
      skipped.set(outcome.status, [...(skipped.get(outcome.status) ?? []), outcome.name]);
    }
    skipped.forEach((names, status) => lines.push(`${names.join(", ")}: ${OUTCOME_TEXT[status] ?? status}.`));
    setSummary(lines);
    if (result.data.sent > 0) onChanged();
  }

  if (owing.length === 0) {
    return <div className={styles.box}><p className={form.hint}>Nobody owes you money right now, so there is nobody to remind.</p></div>;
  }

  return (
    <div className={styles.box} role="group" aria-label="Remind everyone who owes you">
      <p className={form.title}>Remind {owing.length} {owing.length === 1 ? "person" : "people"} · {formatMoney(owing.reduce((sum, person) => sum + person.owed, 0))}</p>

      <div className={styles.block}>
        <b>Email</b>
        <small>{emailReminders ? `${withEmail.length} of ${owing.length} have an email saved. Sent for you in one tap, once a day each.` : "Email reminders are not set up on the server yet."}</small>
        <button type="button" className={form.primary} onClick={emailAll} disabled={busy || !emailReminders || withEmail.length === 0}>{busy ? "Sending…" : `Email ${withEmail.length}`}</button>
        {summary.map((line) => <small key={line} role="status">{line}</small>)}
        {error ? <small className={styles.error} role="alert">{error}</small> : null}
      </div>

      <div className={styles.block}>
        <b>WhatsApp or SMS, one at a time</b>
        <small>{withMobile.length} of {owing.length} have a mobile number saved. Each tap opens the chat with the message typed; press Send there, then come back.</small>
        <div className={styles.channels} role="group" aria-label="Send by">
          <button type="button" className={`${styles.channel} ${channel === "whatsapp" ? styles.on : ""}`} aria-pressed={channel === "whatsapp"} onClick={() => pick("whatsapp")}>WhatsApp</button>
          <button type="button" className={`${styles.channel} ${channel === "sms" ? styles.on : ""}`} aria-pressed={channel === "sms"} onClick={() => pick("sms")}>SMS</button>
        </div>
        {withMobile.length === 0 ? (
          <small>No mobile numbers yet. Open a person, then Edit, to add one.</small>
        ) : current ? (
          <button type="button" className={form.primary} onClick={openCurrent}>
            {next === 0 ? `Start: ${label} ${current.name}` : `Next: ${label} ${current.name}`} ({next + 1} of {withMobile.length})
          </button>
        ) : (
          <>
            <small role="status">Done: all {withMobile.length} opened.</small>
            <button type="button" className={form.secondary} onClick={() => setNext(0)}>Start again</button>
          </>
        )}
        {owing.length > withMobile.length ? <small>No number: {owing.filter((person) => !person.mobile).map((person) => person.name).join(", ")}.</small> : null}
      </div>
    </div>
  );
}
