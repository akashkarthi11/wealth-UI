"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, PASSWORD_MIN_LENGTH } from "@/lib/constants";

import ConfirmDialog from "./ConfirmDialog";
import Field from "./Field";
import { LockIcon, MailIcon } from "./icons";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import styles from "./PasswordResetPanel.module.css";

// Admin sets a new password for an account. The BSS signs that account out everywhere.
export default function PasswordResetPanel() {
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [asking, setAsking] = useState(false);

  // A blank email goes straight to the server check; a filled one asks first.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (email.trim()) setAsking(true);
    else void send();
  }

  async function send() {
    setAsking(false);
    setBusy(true);
    setMessage(null);
    const result = await apiPost(ENDPOINTS.users.passwordReset, { email, newPassword });
    setBusy(false);
    if (result.ok) {
      setNewPassword("");
      setMessage({ ok: true, text: "Password reset. Every older session of that account was signed out." });
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  return (
    <Panel page title="Reset a password" hint="Set a new password for an account. That account is signed out on every device.">
      <form onSubmit={submit} noValidate className={styles.form}>
        <div className={styles.fields}>
          <Field id="reset-email" label="Account email" type="email" inputMode="email" autoComplete="off" icon={<MailIcon />} value={email} onChange={setEmail} />
          <Field
            id="reset-password"
            label="New password"
            type="password"
            autoComplete="new-password"
            icon={<LockIcon />}
            value={newPassword}
            onChange={setNewPassword}
            help={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          />
        </div>
        <div className={styles.footer}>
          {message ? (message.ok ? <p className={styles.ok} role="status">{message.text}</p> : <StateMessage kind="error" text={message.text} />) : <span />}
          <button className={styles.button} type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</button>
        </div>
      </form>
      {asking ? (
        <ConfirmDialog title={`Reset ${email.trim()}'s password and sign them out everywhere?`} confirmLabel="Reset password" danger onConfirm={() => void send()} onCancel={() => setAsking(false)}>
          <p>The old password stops working and every device of this account is signed out now.</p>
        </ConfirmDialog>
      ) : null}
    </Panel>
  );
}
