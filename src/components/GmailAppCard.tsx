"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, GMAIL_CALLBACK_PATH } from "@/lib/constants";
import type { GmailStatus } from "@/lib/types";
import { copyText } from "@/lib/clipboard";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";

import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LockIcon, MailIcon, UserIcon } from "./icons";
import Panel from "./Panel";
import StateMessage from "./StateMessage";

// Admin: the Google OAuth client every user connects Gmail through, and how far back and how many mails a read looks at. The secret is stored encrypted and never shown again; blank keeps the saved one.
// With open and onToggle it is a row of the Connections list (the form opens under it); without them it is a panel of its own.
const DAYS_MIN = 7;
const DAYS_MAX = 730;
const MAILS_MIN = 1;
const MAILS_MAX = 100;

function inRange(text: string, min: number, max: number) {
  return /^[0-9]+$/.test(text) && Number(text) >= min && Number(text) <= max;
}

const DIGITS_ONLY = /[^0-9]/g;
// What a saved Google client shows in its boxes: the start of the id and dots for the secret. It is never the real value; only a box the user changed is sent.
const SECRET_MASK = "••••••••••••";

export default function GmailAppCard({ open, onToggle }: { open?: boolean; onToggle?: () => void }) {
  const { data, loading, error, reload } = useApi<GmailStatus>(ENDPOINTS.gmail.status);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [redirect, setRedirect] = useState("");
  const [statementDays, setStatementDays] = useState("");
  const [statementMax, setStatementMax] = useState("");
  const [alertDays, setAlertDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setRedirect(`${window.location.origin}${GMAIL_CALLBACK_PATH}`), []);
  // The saved values fill the boxes each time they are loaded: the client in masked form, the numbers as they are.
  useEffect(() => {
    if (!data) return;
    setClientId(data.appConfigured ? data.clientIdMasked ?? "" : "");
    setClientSecret(data.appConfigured ? SECRET_MASK : "");
    setStatementDays(String(data.statementDays ?? 180));
    setStatementMax(String(data.statementMax ?? 40));
    setAlertDays(String(data.alertDays ?? 35));
  }, [data]);

  if (loading && !data) return <StateMessage kind="loading" text="Checking the Google client…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The Google client could not be loaded."} onRetry={reload} />;

  const numbersOk = inRange(statementDays, DAYS_MIN, DAYS_MAX) && inRange(statementMax, MAILS_MIN, MAILS_MAX) && inRange(alertDays, DAYS_MIN, DAYS_MAX);
  // Only what the user changed is sent; a box left as loaded (masked or unchanged) keeps the saved value.
  const idChanged = clientId.trim() !== "" && clientId.trim() !== (data.clientIdMasked ?? "");
  const secretChanged = clientSecret !== "" && clientSecret !== SECRET_MASK;
  const daysChanged = statementDays !== String(data.statementDays ?? 180);
  const maxChanged = statementMax !== String(data.statementMax ?? 40);
  const alertChanged = alertDays !== String(data.alertDays ?? 35);
  const changed = idChanged || secretChanged || daysChanged || maxChanged || alertChanged;
  const canSave = !busy && numbersOk && changed && (data.appConfigured || (idChanged && secretChanged));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailStatus>(ENDPOINTS.gmail.appSave, {
      clientId: idChanged ? clientId.trim() : undefined,
      clientSecret: secretChanged ? clientSecret : undefined,
      statementDays: daysChanged ? Number(statementDays) : undefined,
      statementMax: maxChanged ? Number(statementMax) : undefined,
      alertDays: alertChanged ? Number(alertDays) : undefined,
    });
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: "Saved." } : { ok: false, text: result.error });
    if (result.ok) reload();
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.gmail.appRemove);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: "Removed. Users cannot connect Gmail until it is set again." } : { ok: false, text: result.error });
    if (result.ok) {
      reload();
    }
  }

  async function copy() {
    setMessage((await copyText(redirect)) ? { ok: true, text: "Address copied." } : { ok: false, text: "Could not copy. Select the address and copy it." });
  }

  const asRow = onToggle !== undefined;
  const formEl = (
    <form className={styles.form} onSubmit={save} noValidate>
      <div className={styles.full}>
        <p className={styles.redirectLabel}>Register this redirect address on the Google client</p>
        <div className={styles.redirect}>
          <code>{redirect || "…"}</code>
          <button type="button" className={cardStyles.secondary} onClick={copy} disabled={!redirect}>Copy</button>
        </div>
      </div>
      <Field id="gmail-client-id" label="Client ID" type="text" autoComplete="off" icon={<UserIcon />} value={clientId} onChange={(next) => { setClientId(next); setMessage(null); }}
        selectOnFocus
        help={data.appConfigured ? "Saved (masked). Type a new one to replace it; leave it to keep it." : "No client ID is saved yet."} />
      <Field
        id="gmail-client-secret"
        label="Client secret"
        type="password"
        autoComplete="new-password"
        icon={<LockIcon />}
        value={clientSecret}
        onChange={(next) => { setClientSecret(next); setMessage(null); }}
        selectOnFocus
        help={data.appConfigured ? "Saved (hidden). Type a new one to replace it; leave it to keep it." : "No client secret is saved yet."}
      />
      <Field id="gmail-statement-days" label="Statements: days back" type="text" inputMode="numeric" maxLength={3} autoComplete="off" icon={<MailIcon />} value={statementDays}
        onChange={(next) => { setStatementDays(next.replace(DIGITS_ONLY, "")); setMessage(null); }} help={`${DAYS_MIN} to ${DAYS_MAX} days. Statement mails newer than this are read.`} />
      <Field id="gmail-statement-max" label="Statements: mails per read" type="text" inputMode="numeric" maxLength={3} autoComplete="off" icon={<MailIcon />} value={statementMax}
        onChange={(next) => { setStatementMax(next.replace(DIGITS_ONLY, "")); setMessage(null); }} help={`${MAILS_MIN} to ${MAILS_MAX} mails each time Read statements is clicked.`} />
      <Field id="gmail-alert-days" label="Bank alerts: days back" type="text" inputMode="numeric" maxLength={3} autoComplete="off" icon={<MailIcon />} value={alertDays}
        onChange={(next) => { setAlertDays(next.replace(DIGITS_ONLY, "")); setMessage(null); }} help={`${DAYS_MIN} to ${DAYS_MAX} days. Alert mails newer than this are read.`} />
      <div className={`${styles.footer} ${styles.full}`}>
        {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{data.appConfigured ? "Users can connect Gmail." : "Users cannot connect Gmail yet."}</span>}
        <span className={styles.buttons}>
          {data.appConfigured ? <button type="button" className={cardStyles.secondary} onClick={remove} disabled={busy}>Remove</button> : null}
          <button type="submit" className={cardStyles.primary} disabled={!canSave}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );

  if (!asRow) {
    return (
      <Panel
        title="Gmail (Google sign-in)"
        hint="The Google OAuth client users connect their Gmail through. Create it in Google Cloud Console (Gmail API on, a Web application client), then save its id and secret here."
        aside={<span className={`${styles.badge} ${data.appConfigured ? styles.on : ""}`}>{data.appConfigured ? "Set up" : "Not set up"}</span>}
      >
        {formEl}
      </Panel>
    );
  }
  return (
    <section className={`${cardStyles.item} ${open ? cardStyles.open : ""}`}>
      <div className={cardStyles.head}>
        <button type="button" className={cardStyles.summary} aria-expanded={open} aria-controls="gmail-app-form" onClick={onToggle}>
          <span className={cardStyles.name}>
            <b>Gmail (Google sign-in)</b>
            <small>google client</small>
          </span>
          <span className={cardStyles.value}>{data.appConfigured ? `client saved · statements ${data.statementDays ?? 180} days · alerts ${data.alertDays ?? 35} days` : "no client saved"}</span>
          <span className={`${cardStyles.status} ${data.appConfigured ? cardStyles.up : ""}`}>{data.appConfigured ? "Set up" : "Not set up"}</span>
          <span className={cardStyles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
      </div>
      <div id="gmail-app-form" hidden={!open} className={styles.rowBody}>
        <p className={styles.rowHint}>Create it in Google Cloud Console (Gmail API on, a Web application client), then save its id and secret here.</p>
        {formEl}
      </div>
    </section>
  );
}
