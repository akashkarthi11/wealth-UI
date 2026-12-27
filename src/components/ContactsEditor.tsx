"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { mobileForSave } from "@/lib/reminders";
import type { Person, PersonSaveResult } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import styles from "./ContactsEditor.module.css";

type Draft = { mobile: string; email: string };

// Every person's mobile number and email in one place, used by the reminders. Only rows that changed are saved; a row with no number or no email is marked, because it cannot be reminded that way.
export default function ContactsEditor({ people, onChanged }: { people: Person[]; onChanged: () => void }) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const valueOf = (person: Person): Draft => drafts[person.id] ?? { mobile: person.mobile ?? "", email: person.email ?? "" };
  const changed = people.filter((person) => {
    const draft = drafts[person.id];
    return draft !== undefined && (draft.mobile.trim() !== (person.mobile ?? "") || draft.email.trim() !== (person.email ?? ""));
  });

  function edit(person: Person, patch: Partial<Draft>) {
    setSaved("");
    setDrafts({ ...drafts, [person.id]: { ...valueOf(person), ...patch } });
  }

  async function save() {
    if (busy || changed.length === 0) return;
    setBusy(true);
    setError("");
    let done = 0;
    for (const person of changed) {
      const draft = valueOf(person);
      const result = await apiPost<PersonSaveResult>(ENDPOINTS.people.personSave, { personId: person.id, mobile: mobileForSave(draft.mobile), email: draft.email.trim() });
      if (!result.ok) {
        setError(`${person.name}: ${result.error}`);
        break;
      }
      done += 1;
    }
    setBusy(false);
    if (done > 0) {
      setSaved(`${done} saved.`);
      setDrafts({});
      onChanged();
    }
  }

  if (people.length === 0) return <p className={form.hint}>Add a person first.</p>;

  return (
    <div className={styles.box} role="group" aria-label="Contact details">
      <p className={form.hint}>Mobile (10 digits get +91) and email for each person. Reminders use these; nothing is sent from here.</p>
      <ul className={styles.list}>
        {people.map((person) => {
          const draft = valueOf(person);
          return (
            <li key={person.id} className={styles.row}>
              <span className={styles.name}>
                <b>{person.name}</b>
                {!draft.mobile.trim() || !draft.email.trim() ? <small>{!draft.mobile.trim() && !draft.email.trim() ? "No number or email" : !draft.mobile.trim() ? "No number" : "No email"}</small> : null}
              </span>
              <input className={form.input} type="tel" inputMode="tel" maxLength={20} autoComplete="off" placeholder="Mobile" aria-label={`Mobile of ${person.name}`} value={draft.mobile} onChange={(event) => edit(person, { mobile: event.target.value })} />
              <input className={form.input} type="email" inputMode="email" maxLength={254} autoComplete="off" placeholder="Email" aria-label={`Email of ${person.name}`} value={draft.email} onChange={(event) => edit(person, { email: event.target.value })} />
            </li>
          );
        })}
      </ul>
      <div className={form.actions}>
        {error ? <span className={form.error} role="alert">{error}</span> : <span className={form.hint}>{saved}</span>}
        <span className={form.buttons}>
          <button type="button" className={form.primary} onClick={save} disabled={busy || changed.length === 0}>{busy ? "Saving…" : changed.length > 0 ? `Save ${changed.length}` : "Save"}</button>
        </span>
      </div>
    </div>
  );
}
