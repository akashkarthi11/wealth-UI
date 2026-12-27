"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { mobileForSave } from "@/lib/reminders";
import type { Person, PersonSaveResult } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import styles from "./PersonActions.module.css";

const decimal = (value: string) => value.replace(/[^\d.]/g, "");
const DAYS_PER_YEAR = 365;

// The yearly rate is kept as a fraction (0.12); the form shows and sends a percentage (12).
const percentText = (fraction: number | null) => (fraction === null ? "" : String(Number((fraction * 100).toFixed(4))));

// Adds a person (no person given) or edits one: name, type, the day it is due by, the interest rate a year (worked out every day on what is owed), a note, a mobile number and an email for reminders, and whether to hide them from the totals.
// Deleting a person is refused by the server while they still have lines or shares.
export default function PersonForm({ person, onSaved, onCancel }: { person?: Person; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(person?.name ?? "");
  const [kind, setKind] = useState(person?.kind === "p2p_platform" || person?.kind === "platform" ? "p2p_platform" : "personal");
  const [dueOn, setDueOn] = useState(person?.dueOn ? person.dueOn.slice(0, 10) : "");
  const [rate, setRate] = useState(percentText(person?.annualRate ?? null));
  const [note, setNote] = useState(person?.note ?? "");
  const [mobile, setMobile] = useState(person?.mobile ?? "");
  const [email, setEmail] = useState(person?.email ?? "");
  const [hidden, setHidden] = useState(person?.hidden ?? false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = `pf-${person?.id ?? "new"}`;
  const perDay = Number(rate) > 0 ? Number(rate) / DAYS_PER_YEAR : 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (name.trim() === "") {
      setError("A person needs a name.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await apiPost<PersonSaveResult>(ENDPOINTS.people.personSave, { personId: person?.id, name: name.trim(), kind, dueOn, annualRate: rate, note: note.trim(), mobile: mobileForSave(mobile), email: email.trim(), hidden });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  async function remove() {
    if (busy || !person) return;
    setBusy(true);
    setError("");
    const result = await apiPost<PersonSaveResult>(ENDPOINTS.people.personSave, { personId: person.id, status: "removed" });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setAsking(false);
      return;
    }
    onSaved();
  }

  return (
    <form className={styles.form} onSubmit={save} noValidate aria-label={person ? `Edit ${person.name}` : "Add a person"}>
      <p className={form.title}>{person ? `Edit ${person.name}` : "Add a person"}</p>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-name`}>Name</label>
        <input id={`${id}-name`} className={form.input} type="text" maxLength={80} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-kind`}>Type</label>
        <select id={`${id}-kind`} className={form.input} value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="personal">Person</option>
          <option value="p2p_platform">Lending platform</option>
        </select>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-due`}>Due by (empty is no due day)</label>
        <input id={`${id}-due`} className={form.input} type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-rate`}>Interest a year (%, empty is none)</label>
        <input id={`${id}-rate`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={rate} onChange={(event) => setRate(decimal(event.target.value))} />
        <p className={form.hint}>{perDay > 0 ? `${rate} % a year is ${perDay.toFixed(4)} % a day, worked out every day on what is still owed. Paying back covers interest first.` : "No interest is charged."}</p>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} className={form.input} type="text" maxLength={300} autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-mobile`}>Mobile number (optional)</label>
        <input id={`${id}-mobile`} className={form.input} type="tel" inputMode="tel" maxLength={20} autoComplete="off" placeholder="98765 43210" value={mobile} onChange={(event) => setMobile(event.target.value)} />
        <p className={form.hint}>Used only for the WhatsApp and SMS reminders you send yourself. A 10-digit number gets +91; type + and the country code for another country.</p>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`${id}-email`}>Email (optional)</label>
        <input id={`${id}-email`} className={form.input} type="email" inputMode="email" maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
        <p className={form.hint}>Where the email reminder goes.</p>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={hidden} onChange={(event) => setHidden(event.target.checked)} />
        <span>Hide from the totals and the list</span>
      </label>
      {person && asking ? (
        <div className={styles.danger}>
          <p>Delete {person.name}? This works only when they have no lines or shares left.</p>
          <div className={form.buttons}>
            <button type="button" className={form.secondary} onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
            <button type="button" className={styles.dangerButton} onClick={remove} disabled={busy}>{busy ? "Deleting…" : "Delete person"}</button>
          </div>
        </div>
      ) : null}
      <div className={form.actions}>
        {error ? <span className={form.error} role="alert">{error}</span> : <span />}
        <span className={form.buttons}>
          {person && !asking ? <button type="button" className={styles.dangerButton} onClick={() => setAsking(true)} disabled={busy}>Delete</button> : null}
          <button type="button" className={form.secondary} onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className={form.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}
