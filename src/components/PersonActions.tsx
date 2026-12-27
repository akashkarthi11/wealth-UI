"use client";

import { FormEvent, useState } from "react";

import { apiGet, apiPost } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney, formatStamp } from "@/lib/format";
import { canRemind, openReminder } from "@/lib/reminders";
import type { Person, PersonEntryResult, PersonMergeResult, PersonSaveResult, ReminderResult, RoundOffResult, ShareUpdateResult, SmsConfig } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import ConfirmDialog from "./ConfirmDialog";
import LendPayLink from "./LendPayLink";
import PersonForm from "./PersonForm";
import styles from "./PersonActions.module.css";

type Mode = "out" | "in" | "round" | "edit" | "share" | "pay" | "remind" | "merge" | "status" | null;

const EMAIL_RESULT: Record<string, string> = {
  sent: "Email sent.",
  already_today: "Already emailed today. Try again tomorrow.",
  no_email: "No email saved for this person.",
  nothing_owed: "Nothing is owed, so there is nothing to remind.",
  failed: "The email could not be sent. Try again later.",
  limit: "Too many emails in one go. Try again later.",
};
const SMS_RESULT: Record<string, string> = {
  queued: "Queued. Your phone sends it within a few minutes.",
  already_queued: "An SMS for this person is already waiting. Cancel it first to choose another day.",
  already_today: "Already reminded today (email or SMS). Try again tomorrow.",
  no_mobile: "No mobile number saved for this person.",
  nothing_owed: "Nothing is owed, so there is nothing to remind.",
  phone_offline: "Your phone has not checked in lately. Open the Wealth SMS app and try again.",
  daily_limit: "20 SMS reminders are already queued today. Try again tomorrow.",
};
const SMS_STATE: Record<string, string> = {
  queued: "Waiting for your phone",
  taken: "Your phone is sending it",
  sent: "Sent by your phone",
  failed: "Your phone could not send it",
  cancelled: "Cancelled",
};
type PersonStatus = "open" | "settled" | "written_off";

const decimal = (value: string) => value.replace(/[^\d.]/g, "");
const SMS_AHEAD_DAYS = 60;

// Today and a later day as yyyy-MM-dd in IST, the clock the server uses for "today".
const istDay = (ahead = 0) => new Date(Date.now() + ahead * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const dayLabel = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// What can be done for one person: money lent or paid back by hand, and a round-off (close everything open into one line and carry what is left forward). A round-off is previewed first and
// stored only on the second tap. Every save asks the list to reload.
export default function PersonActions({ person, others = [], emailReminders = false, smsReady = false, onChanged }: { person: Person; others?: Person[]; emailReminders?: boolean; smsReady?: boolean; onChanged: () => void }) {
  const [mode, setMode] = useState<Mode>(null);
  const [amount, setAmount] = useState("");
  const [back, setBack] = useState("");
  const [carried, setCarried] = useState("");
  const [on, setOn] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<RoundOffResult | null>(null);
  const [into, setInto] = useState("");
  const [writeOff, setWriteOff] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [emailNote, setEmailNote] = useState("");
  const [smsDay, setSmsDay] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmShare, setConfirmShare] = useState<"stop" | "renew" | null>(null);
  const id = `pa-${person.id}`;
  // A later day holds the SMS back; today or nothing sends it at once (and then the phone must have checked in lately).
  const later = smsDay > istDay();

  function open(next: Mode) {
    setMode(mode === next ? null : next);
    setAmount("");
    setBack("");
    setCarried("");
    setOn("");
    setNote("");
    setPreview(null);
    setLink("");
    setCopied(false);
    setEmailNote("");
    setSmsDay("");
    setInto("");
    setWriteOff(false);
    setError("");
  }

  // Settled and written off both mean the person owes nothing now (they move to History, shown with 0); reopen counts what is owed again. Lending to a settled person reopens them by itself.
  async function setStatus(status: PersonStatus) {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<PersonSaveResult>(ENDPOINTS.people.personSave, { personId: person.id, status });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    open(null);
    onChanged();
  }

  // One email reminder to this person; the server allows one a day and says what happened.
  async function emailReminder() {
    if (busy) return;
    setBusy(true);
    setError("");
    setEmailNote("");
    const result = await apiPost<ReminderResult>(ENDPOINTS.people.reminderEmail, { personId: person.id });
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    setEmailNote(result.data.configured ? EMAIL_RESULT[result.data.outcomes[0]?.status ?? ""] ?? "Done." : "Email reminders are not set up on the server yet.");
    if (result.data.sent > 0) onChanged();
  }

  // One SMS reminder queued for the owner's own phone to send, now or on the chosen day; the server says what happened.
  async function smsReminder() {
    if (busy) return;
    setBusy(true);
    setError("");
    setEmailNote("");
    const result = await apiPost<ReminderResult>(ENDPOINTS.people.reminderSms, { personId: person.id, sendOn: smsDay || undefined });
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    const status = result.data.outcomes[0]?.status ?? "";
    setEmailNote(status === "queued" && later ? `Scheduled for ${dayLabel(smsDay)}. From 9 am that day your phone sends it, if ${person.name} still owes money.` : SMS_RESULT[status] ?? "Done.");
    if ((result.data.queued ?? 0) > 0) {
      setSmsDay("");
      onChanged();
    }
  }

  // Takes a queued message back while the phone has not taken it; the person's day is given back.
  async function smsCancel() {
    if (busy || !person.lastSmsId) return;
    setBusy(true);
    setError("");
    setEmailNote("");
    const result = await apiPost<boolean>(ENDPOINTS.people.reminderSmsCancel, { id: person.lastSmsId });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEmailNote("Cancelled.");
    onChanged();
  }

  // The same person entered twice: everything of this person moves to the one chosen, this name becomes another name of theirs, and this entry is removed.
  async function mergeInto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || into === "") return;
    setBusy(true);
    setError("");
    const result = await apiPost<PersonMergeResult>(ENDPOINTS.people.mergePeople, { fromId: person.id, intoId: into });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    open(null);
    onChanged();
  }

  // Making a new link replaces the old one; its address is shown this once. Stopping sharing makes the link stop working.
  async function shareUpdate(enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    setCopied(false);
    const result = await apiPost<ShareUpdateResult>(ENDPOINTS.people.shareUpdate, { personId: person.id, enabled });
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    // The link must open on the person's own phone, so its address comes from the server's environment (WEALTH_PUBLIC_URL), not from the address this page was opened with (localhost on the PC).
    const config = await apiGet<SmsConfig>(ENDPOINTS.sms.config);
    const address = config.ok && config.data?.address ? config.data.address : window.location.origin;
    setLink(result.data.shared && result.data.path ? `${address}${result.data.path}` : "");
    onChanged();
  }

  async function copyLink() {
    const done = await copyText(link);
    setCopied(done);
    setError(done ? "" : "Could not copy automatically. Press and hold the link, choose Select all, then Copy.");
  }

  // Any change to a round-off field drops the preview, so what is confirmed is what was shown.
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPreview(null);
  };

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!(Number(amount) > 0)) {
      setError("Enter an amount of more than 0.");
      return;
    }
    setBusy(true);
    setError("");
    const saved = await apiPost<PersonEntryResult>(ENDPOINTS.people.entryCreate, { personId: person.id, direction: mode, amount: Number(amount), occurredOn: on || undefined, note: note.trim() || undefined });
    setBusy(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    open(null);
    onChanged();
  }

  const roundBody = (dryRun: boolean) => ({
    personId: person.id,
    alreadyBack: back === "" ? undefined : Number(back),
    newAmount: carried === "" ? undefined : Number(carried),
    closedOn: on || undefined,
    note: note.trim() || undefined,
    dryRun,
  });

  async function roundOff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<RoundOffResult>(ENDPOINTS.people.roundOff, roundBody(preview === null));
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    if (preview === null) {
      setPreview(result.data);
      return;
    }
    open(null);
    onChanged();
  }

  return (
    <div className={styles.actions}>
      <div className={styles.buttons} role="group" aria-label={`Actions for ${person.name}`}>
        <button type="button" className={`${styles.button} ${mode === "out" ? styles.on : ""}`} aria-pressed={mode === "out"} onClick={() => open("out")}>Lent</button>
        <button type="button" className={`${styles.button} ${mode === "in" ? styles.on : ""}`} aria-pressed={mode === "in"} onClick={() => open("in")}>Paid back</button>
        {person.items.length > 0 ? (
          <button type="button" className={`${styles.button} ${mode === "round" ? styles.on : ""}`} aria-pressed={mode === "round"} onClick={() => open("round")}>Round off</button>
        ) : null}
        <button type="button" className={`${styles.button} ${mode === "edit" ? styles.on : ""}`} aria-pressed={mode === "edit"} onClick={() => open("edit")}>Edit</button>
        <button type="button" className={`${styles.button} ${mode === "share" ? styles.on : ""}`} aria-pressed={mode === "share"} onClick={() => open("share")}>Share link</button>
        {canRemind(person) ? <button type="button" className={`${styles.button} ${mode === "remind" ? styles.on : ""}`} aria-pressed={mode === "remind"} onClick={() => open("remind")}>Remind</button> : null}
        {person.owed > 0 ? <button type="button" className={`${styles.button} ${mode === "pay" ? styles.on : ""}`} aria-pressed={mode === "pay"} onClick={() => open("pay")}>Payment link</button> : null}
        <button type="button" className={`${styles.button} ${mode === "status" ? styles.on : ""}`} aria-pressed={mode === "status"} onClick={() => open("status")}>{person.status === "open" ? "Settle or write off" : "Reopen"}</button>
        {others.length > 0 ? <button type="button" className={`${styles.button} ${mode === "merge" ? styles.on : ""}`} aria-pressed={mode === "merge"} onClick={() => open("merge")}>Merge with</button> : null}
      </div>

      {mode === "pay" ? <LendPayLink person={person} /> : null}

      {mode === "remind" ? (
        <div className={styles.form} role="group" aria-label={`Remind ${person.name}`}>
          <p className={form.title}>Remind {person.name}</p>
          <p className={form.hint}>WhatsApp and SMS open on your phone with the message typed; you press Send. Email is sent for you, once a day.</p>
          <div className={form.buttons}>
            <button type="button" className={form.primary} onClick={() => openReminder("whatsapp", person)} disabled={!person.mobile}>WhatsApp</button>
            <button type="button" className={form.secondary} onClick={() => openReminder("sms", person)} disabled={!person.mobile}>SMS</button>
            <button type="button" className={form.secondary} onClick={smsReminder} disabled={busy || !person.mobile || (!smsReady && !later) || person.lastSmsStatus === "queued" || person.lastSmsStatus === "taken"}>{later ? `SMS on ${dayLabel(smsDay)}` : "SMS from my phone"}</button>
            <button type="button" className={form.secondary} onClick={emailReminder} disabled={busy || !person.email || !emailReminders}>{busy ? "Sending…" : "Email"}</button>
          </div>
          {person.mobile ? (
            <>
              <label className={form.hint} htmlFor={`${id}-sms-day`}>Send the phone SMS on (leave empty to send now)</label>
              <input id={`${id}-sms-day`} className={form.input} type="date" value={smsDay} min={istDay()} max={istDay(SMS_AHEAD_DAYS)} onChange={(event) => setSmsDay(event.target.value)} />
            </>
          ) : null}
          {!person.mobile ? <p className={form.hint}>No mobile number saved. Use Edit to add one.</p> : null}
          {person.mobile && !smsReady && !later ? <p className={form.hint}>SMS from my phone needs the Wealth SMS app (with SMS sending allowed) open on your phone lately. Link it in Connections. Choosing a later day works without it.</p> : null}
          {person.lastSmsStatus === "queued" && person.smsSendOn ? <p className={form.hint}>Scheduled for {dayLabel(person.smsSendOn)}. From 9 am that day it is checked again and skipped if nothing is owed.</p> : null}
          {person.lastSmsStatus && !(person.lastSmsStatus === "queued" && person.smsSendOn) ? <p className={form.hint}>{SMS_STATE[person.lastSmsStatus] ?? person.lastSmsStatus}{person.lastSmsAt ? ` ${formatStamp(person.lastSmsAt)}` : ""}{(person.lastSmsStatus === "failed" || person.lastSmsStatus === "cancelled") && person.lastSmsError ? `: ${person.lastSmsError}` : ""}.</p> : null}
          {person.lastSmsStatus === "queued" && person.lastSmsId ? <div className={form.buttons}><button type="button" className={form.secondary} onClick={smsCancel} disabled={busy}>Cancel the SMS</button></div> : null}
          {!person.email ? <p className={form.hint}>No email saved. Use Edit to add one.</p> : !emailReminders ? <p className={form.hint}>Email reminders are not set up on the server yet.</p> : null}
          {person.lastRemindedAt ? <p className={form.hint}>Last emailed {formatStamp(person.lastRemindedAt)}.</p> : null}
          {emailNote ? <p className={form.hint} role="status">{emailNote}</p> : null}
          {error ? <span className={form.error} role="alert">{error}</span> : null}
        </div>
      ) : null}

      {mode === "edit" ? <PersonForm person={person} onSaved={() => { open(null); onChanged(); }} onCancel={() => open(null)} /> : null}

      {mode === "status" ? (
        <div className={styles.form} role="group" aria-label={`Status of ${person.name}`}>
          <p className={form.title}>{person.status === "open" ? `Close ${person.name}` : `Reopen ${person.name}`}</p>
          {person.status === "open" ? (
            <>
              <p className={form.hint}>Settled: everything is paid. Written off: you let the rest go. Either way they move to History with 0 owed, and the lines stay. Lending to them again reopens them.</p>
              {writeOff ? (
                <div className={styles.danger}>
                  <p>Write off {person.name}? {formatMoney(person.owed)} stops counting as owed to you.</p>
                  <div className={form.buttons}>
                    <button type="button" className={form.secondary} onClick={() => setWriteOff(false)} disabled={busy}>Cancel</button>
                    <button type="button" className={styles.dangerButton} onClick={() => setStatus("written_off")} disabled={busy}>{busy ? "Saving…" : "Write off"}</button>
                  </div>
                </div>
              ) : null}
              <div className={form.actions}>
                {error ? <span className={form.error} role="alert">{error}</span> : <span />}
                <span className={form.buttons}>
                  {!writeOff ? <button type="button" className={styles.dangerButton} onClick={() => setWriteOff(true)} disabled={busy}>Write off all</button> : null}
                  <button type="button" className={form.primary} onClick={() => setStatus("settled")} disabled={busy}>{busy ? "Saving…" : "Mark settled"}</button>
                </span>
              </div>
            </>
          ) : (
            <>
              <p className={form.hint}>{person.name} is {person.status === "settled" ? "settled" : "written off"}. Reopen to count what is owed again, with its interest.</p>
              <div className={form.actions}>
                {error ? <span className={form.error} role="alert">{error}</span> : <span />}
                <span className={form.buttons}>
                  <button type="button" className={form.primary} onClick={() => setStatus("open")} disabled={busy}>{busy ? "Saving…" : "Reopen"}</button>
                </span>
              </div>
            </>
          )}
        </div>
      ) : null}

      {mode === "merge" ? (
        <form className={styles.form} onSubmit={mergeInto} noValidate aria-label={`Merge ${person.name}`}>
          <p className={form.title}>Merge {person.name} with</p>
          <p className={form.hint}>For the same person entered twice. Everything of {person.name} moves to the person you pick, {person.name} becomes another name of theirs, and this entry is removed. Nothing is lost.</p>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-merge`}>Keep this person</label>
            <select id={`${id}-merge`} className={form.input} value={into} onChange={(event) => setInto(event.target.value)}>
              <option value="">Choose a person</option>
              {others.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
            </select>
          </div>
          <div className={form.actions}>
            {error ? <span className={form.error} role="alert">{error}</span> : <span />}
            <span className={form.buttons}>
              <button type="button" className={form.secondary} onClick={() => open(null)} disabled={busy}>Cancel</button>
              <button type="submit" className={form.primary} disabled={busy || into === ""}>{busy ? "Merging…" : "Merge"}</button>
            </span>
          </div>
        </form>
      ) : null}

      {mode === "share" ? (
        <div className={styles.form} role="group" aria-label={`Share link for ${person.name}`}>
          <p className={form.title}>Share link for {person.name}</p>
          <p className={form.hint}>
            Anyone with the link sees only {person.name}&apos;s own lines and remarks: no accounts, no transfer text, nobody else.{" "}
            {person.sharedSince ? `A link was made ${formatStamp(person.sharedSince)}. Its address is not kept, so a new link replaces it and is the only way to see it again.` : "There is no link yet."}
          </p>
          {link ? (
            <div className={styles.linkBox}>
              <input className={form.input} type="text" readOnly value={link} aria-label="Share link" onFocus={(event) => event.target.select()} />
              <button type="button" className={form.secondary} onClick={copyLink}>{copied ? "Copied" : "Copy"}</button>
            </div>
          ) : null}
          <div className={form.actions}>
            {error ? <span className={form.error} role="alert">{error}</span> : <span />}
            <span className={form.buttons}>
              {person.sharedSince || link ? <button type="button" className={styles.dangerButton} onClick={() => setConfirmShare("stop")} disabled={busy}>Stop sharing</button> : null}
              <button type="button" className={form.primary} onClick={() => (person.sharedSince || link ? setConfirmShare("renew") : void shareUpdate(true))} disabled={busy}>{busy ? "Working…" : person.sharedSince || link ? "Make a new link" : "Make a link"}</button>
            </span>
          </div>
        </div>
      ) : null}
      {confirmShare ? (
        <ConfirmDialog title={confirmShare === "stop" ? "Stop sharing?" : "Make a new link?"} confirmLabel={confirmShare === "stop" ? "Stop sharing" : "Make a new link"} danger onCancel={() => setConfirmShare(null)} onConfirm={() => { const enable = confirmShare === "renew"; setConfirmShare(null); void shareUpdate(enable); }}>
          <p>This breaks the link {person.name} already has.</p>
        </ConfirmDialog>
      ) : null}

      {mode === "out" || mode === "in" ? (
        <form className={styles.form} onSubmit={saveEntry} noValidate aria-label={mode === "out" ? "Add money lent" : "Add money paid back"}>
          <p className={form.title}>{mode === "out" ? `Lent to ${person.name}` : `Paid back by ${person.name}`}</p>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-amount`}>Amount (₹)</label>
            <input id={`${id}-amount`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(decimal(event.target.value))} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-on`}>Date (empty is today)</label>
            <input id={`${id}-on`} className={form.input} type="date" value={on} onChange={(event) => setOn(event.target.value)} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-note`}>Note (optional)</label>
            <input id={`${id}-note`} className={form.input} type="text" maxLength={300} autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          <div className={form.actions}>
            {error ? <span className={form.error} role="alert">{error}</span> : <span />}
            <span className={form.buttons}>
              <button type="button" className={form.secondary} onClick={() => open(null)} disabled={busy}>Cancel</button>
              <button type="submit" className={form.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </span>
          </div>
        </form>
      ) : null}

      {mode === "round" ? (
        <form className={styles.form} onSubmit={roundOff} noValidate aria-label={`Round off ${person.name}`}>
          <p className={form.title}>Round off {person.name}</p>
          <p className={form.hint}>Closes every open line into one and carries one new amount forward. Leave the amounts empty to carry what is still owed.</p>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-back`}>Already paid back, not recorded yet (₹)</label>
            <input id={`${id}-back`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={back} onChange={(event) => edit(setBack)(decimal(event.target.value))} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-carried`}>New amount to carry forward (₹, optional)</label>
            <input id={`${id}-carried`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={carried} onChange={(event) => edit(setCarried)(decimal(event.target.value))} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-round-on`}>Date (empty is today)</label>
            <input id={`${id}-round-on`} className={form.input} type="date" value={on} onChange={(event) => edit(setOn)(event.target.value)} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor={`${id}-round-note`}>Note (optional)</label>
            <input id={`${id}-round-note`} className={form.input} type="text" maxLength={300} autoComplete="off" value={note} onChange={(event) => edit(setNote)(event.target.value)} />
          </div>
          {preview ? (
            <ul className={styles.summary} aria-label="What the round-off will do">
              <li><span>Lines closed</span><b>{preview.closedItems}</b></li>
              <li><span>Owed now</span><b>{formatMoney(preview.totalOwed)}</b></li>
              <li><span>Already back</span><b>{formatMoney(preview.alreadyBack)}</b></li>
              <li><span>Carried forward</span><b>{formatMoney(preview.newAmount)}</b></li>
              {preview.roundedBy !== 0 ? <li><span>Let go</span><b>{formatMoney(preview.roundedBy)}</b></li> : null}
            </ul>
          ) : null}
          <div className={form.actions}>
            {error ? <span className={form.error} role="alert">{error}</span> : <span />}
            <span className={form.buttons}>
              <button type="button" className={form.secondary} onClick={() => open(null)} disabled={busy}>Cancel</button>
              <button type="submit" className={form.primary} disabled={busy}>{busy ? "Working…" : preview ? "Confirm round off" : "Preview"}</button>
            </span>
          </div>
        </form>
      ) : null}
    </div>
  );
}
