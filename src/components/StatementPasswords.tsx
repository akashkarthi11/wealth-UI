"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { GmailStatementSecrets, GmailStatus } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import cardBodyStyles from "./GmailCard.module.css";
import { ChevronIcon, EyeIcon, EyeOffIcon } from "./icons";
import styles from "./StatementPasswords.module.css";

const PAN_LENGTH = 10;
const DOB_LENGTH = 8;
const NAME_LENGTH = 4;
const PAN_SHAPE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const NAME_SHAPE = /^[A-Z]{4}$/;
const AUTO_HIDE_MS = 60_000;
const EXTRA_LABEL = /^[A-Za-z0-9 _-]{1,30}$/;
const EXTRA_VALUE_MAX = 100;

// DDMMYYYY: eight digits that make a real date.
function validDob(text: string): boolean {
  if (!/^\d{8}$/.test(text)) return false;
  const day = Number(text.slice(0, 2));
  const month = Number(text.slice(2, 4));
  const year = Number(text.slice(4));
  const date = new Date(year, month - 1, day);
  return year >= 1900 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

// The credentials bank statement PDFs are locked with (PAN, date of birth, the first four letters of the name), as a list that opens on a tap. Each row shows its value masked or
// "Not saved"; Show fetches the user's own saved values and hides them again after a minute, on a second tap or on closing. Typed values are sent once and cleared; nothing is
// kept in the browser or put in an address.
export default function StatementPasswords({ passwordsSet, panSaved, dobSaved, nameSaved, extraLabels = [], onChanged }: {
  passwordsSet: boolean;
  panSaved: boolean;
  dobSaved: boolean;
  nameSaved: boolean;
  extraLabels?: string[];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pan, setPan] = useState("");
  const [dob, setDob] = useState("");
  const [name4, setName4] = useState("");
  const [shown, setShown] = useState(false);
  const [extraLabel, setExtraLabel] = useState("");
  const [extraValue, setExtraValue] = useState("");
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const panOk = pan === "" || PAN_SHAPE.test(pan);
  const dobOk = dob === "" || validDob(dob);
  const nameOk = name4 === "" || NAME_SHAPE.test(name4);
  const canSave = !busy && (pan !== "" || dob !== "" || name4 !== "") && panOk && dobOk && nameOk;
  const canAdd = !busy && EXTRA_LABEL.test(extraLabel.trim()) && extraValue.trim() !== "";

  function hide() {
    setShown(false);
    setPan("");
    setDob("");
    setName4("");
    setExtras({});
  }

  useEffect(() => {
    if (!shown) return undefined;
    const timer = window.setTimeout(hide, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  function toggle() {
    if (open) {
      hide();
      setClearing(false);
    }
    setOpen((now) => !now);
  }

  async function reveal() {
    if (shown) {
      hide();
      return;
    }
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatementSecrets>(ENDPOINTS.gmail.statementReveal, {});
    setBusy(false);
    if (response.ok && response.data) {
      setPan(response.data.pan ?? "");
      setDob(response.data.dob ?? "");
      setName4(response.data.name4 ?? "");
      setExtras(response.data.extras ?? {});
      setShown(true);
    } else setMessage({ ok: false, text: response.ok ? "Nothing saved to show." : response.error });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatus>(ENDPOINTS.gmail.statementSave, { pan, dob, name4 });
    setBusy(false);
    if (response.ok) {
      hide();
      setMessage({ ok: true, text: "Saved. They are kept encrypted." });
      onChanged();
    } else setMessage({ ok: false, text: response.error });
  }

  async function addExtra() {
    if (!canAdd) return;
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatus>(ENDPOINTS.gmail.statementSave, { extraLabel: extraLabel.trim(), extraValue: extraValue.trim() });
    setBusy(false);
    if (response.ok) {
      setExtraLabel("");
      setExtraValue("");
      hide();
      setMessage({ ok: true, text: "Added. It is kept encrypted and tried on locked statements." });
      onChanged();
    } else setMessage({ ok: false, text: response.error });
  }

  async function removeExtra(label: string) {
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatus>(ENDPOINTS.gmail.statementSave, { removeExtra: label });
    setBusy(false);
    if (response.ok) {
      hide();
      setMessage({ ok: true, text: `Removed ${label}.` });
      onChanged();
    } else setMessage({ ok: false, text: response.error });
  }

  async function clear() {
    setBusy(true);
    setMessage(null);
    const response = await apiPost<GmailStatus>(ENDPOINTS.gmail.statementClear);
    setBusy(false);
    setClearing(false);
    if (response.ok) {
      hide();
      setMessage({ ok: true, text: "Cleared. The saved credentials are removed." });
      onChanged();
    } else setMessage({ ok: false, text: response.error });
  }

  const rows = [
    {
      id: "statement-pan", label: "PAN", saved: panSaved, value: pan, type: "text", mode: "text" as const, max: PAN_LENGTH, ok: panOk, example: "ABCDE1234F",
      bad: "5 letters, 4 digits, 1 letter.", onChange: (next: string) => setPan(next.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, PAN_LENGTH)),
    },
    {
      id: "statement-dob", label: "Date of birth", saved: dobSaved, value: dob, type: shown ? "text" : "password", mode: "numeric" as const, max: DOB_LENGTH, ok: dobOk, example: "DDMMYYYY",
      bad: "Eight digits: day, month, year.", onChange: (next: string) => setDob(next.replace(/\D/g, "").slice(0, DOB_LENGTH)),
    },
    {
      id: "statement-name", label: "First 4 letters of name", saved: nameSaved, value: name4, type: "text", mode: "text" as const, max: NAME_LENGTH, ok: nameOk, example: "For HDFC cards",
      bad: "Four letters.", onChange: (next: string) => setName4(next.toUpperCase().replace(/[^A-Z]/g, "").slice(0, NAME_LENGTH)),
    },
  ];

  return (
    <div className={styles.block}>
      <button type="button" className={styles.toggle} onClick={toggle} aria-expanded={open} aria-controls="statement-credentials">
        <span className={styles.title}>Credentials</span>
        <span className={styles.end}>
          <span className={`${cardBodyStyles.badge} ${passwordsSet ? cardBodyStyles.up : ""}`}>{passwordsSet ? "Saved" : "Not saved"}</span>
          <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
        </span>
      </button>

      {open ? (
        <form id="statement-credentials" className={styles.body} onSubmit={save} noValidate autoComplete="off">
          <p className={styles.note}>Bank statement PDFs are locked with these. They are kept encrypted and used only to open your own statements.</p>
          <ul className={styles.list}>
            {rows.map((row) => (
              <li key={row.id} className={styles.row}>
                <label htmlFor={row.id} className={styles.label}>
                  {row.label}
                  {row.value !== "" && !row.ok ? <small className={styles.bad}>{row.bad}</small> : <small>{row.saved ? "Saved" : row.example}</small>}
                </label>
                <input
                  id={row.id}
                  className={`${cardStyles.input} ${styles.value}`}
                  type={row.type}
                  inputMode={row.mode}
                  autoComplete="off"
                  maxLength={row.max}
                  placeholder={row.saved ? "••••••••  saved" : "Not saved"}
                  value={row.value}
                  aria-invalid={row.value !== "" && !row.ok}
                  onChange={(event) => { row.onChange(event.target.value); setMessage(null); }}
                />
              </li>
            ))}
          </ul>

          <p className={styles.extraHead}>Other passwords</p>
          {extraLabels.length === 0 ? <p className={styles.note}>None added. Add the password of a statement the three above do not open (for example a bank that uses its own).</p> : null}
          {extraLabels.map((label) => (
            <div key={label} className={styles.extraRow}>
              <b>{label}</b>
              <code>{shown && extras[label] !== undefined ? extras[label] : "••••••••"}</code>
              <button type="button" className={cardStyles.secondary} onClick={() => removeExtra(label)} disabled={busy} aria-label={`Remove ${label}`}>Remove</button>
            </div>
          ))}
          <div className={styles.addRow}>
            <input className={cardStyles.input} type="text" autoComplete="off" maxLength={30} placeholder="Label, for example Slice" aria-label="Credential label" value={extraLabel}
              onChange={(event) => { setExtraLabel(event.target.value); setMessage(null); }} />
            <input className={cardStyles.input} type="password" autoComplete="new-password" maxLength={EXTRA_VALUE_MAX} placeholder="Password" aria-label="Credential password" value={extraValue}
              onChange={(event) => { setExtraValue(event.target.value); setMessage(null); }} />
            <button type="button" className={cardStyles.primary} onClick={addExtra} disabled={!canAdd}>Add credential</button>
          </div>

          {clearing ? (
            <div className={cardBodyStyles.confirm} role="alertdialog" aria-label="Clear credentials">
              <p>Clear the saved PAN, date of birth, name letters and every other password? Statements stay locked until you save them again.</p>
              <div className={cardStyles.buttons}>
                <button type="button" className={cardStyles.secondary} onClick={() => setClearing(false)} disabled={busy}>Keep them</button>
                <button type="button" className={cardBodyStyles.danger} onClick={clear} disabled={busy}>{busy ? "Clearing…" : "Yes, clear"}</button>
              </div>
            </div>
          ) : (
            <div className={styles.actions}>
              {passwordsSet ? (
                <button type="button" className={cardStyles.secondary} onClick={reveal} disabled={busy} aria-pressed={shown}>
                  {shown ? <EyeOffIcon /> : <EyeIcon />} {shown ? "Hide" : "Show"}
                </button>
              ) : null}
              {passwordsSet ? <button type="button" className={cardStyles.secondary} onClick={() => setClearing(true)} disabled={busy}>Clear</button> : null}
              <button type="submit" className={cardStyles.primary} disabled={!canSave}>{busy ? "Saving…" : "Save"}</button>
            </div>
          )}
          {message ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
