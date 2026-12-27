"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, PASSWORD_MIN_LENGTH } from "@/lib/constants";
import type { SignupCodeInfo } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./ConnectionCard.module.css";
import Field from "./Field";
import { KeyIcon } from "./icons";
import StateMessage from "./StateMessage";

const STATE_TEXT: Record<SignupCodeInfo["status"], string> = { saved: "Code saved here", closed: "Closed", deployed: "Server setting" };
const STATE_HELP: Record<SignupCodeInfo["status"], string> = {
  saved: "New users need the code saved here. It is stored encrypted and never shown again.",
  closed: "Nobody can sign up. Save a code to open sign-up again.",
  deployed: "New users need the access code set on the server (WEALTH_ACCESS_KEY).",
};

// The code a new user must type on the Sign up page. An admin can save a new one, close sign-up, or go back to the server's own code. The code is never shown.
export default function SignupCodeCard() {
  const { data, loading, error, reload } = useApi<SignupCodeInfo>(ENDPOINTS.signupCode.get, {});
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the sign-up code…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The sign-up code setting could not be loaded."} onRetry={reload} /></div>;

  const signupOpen = data.passwordSet;
  const valid = code.length >= PASSWORD_MIN_LENGTH;

  async function send(endpoint: string, body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<SignupCodeInfo>(endpoint, body);
    setBusy(false);
    if (result.ok) {
      setCode("");
      setMessage({ ok: true, text: done });
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (valid && !busy) void send(ENDPOINTS.signupCode.update, { password: code }, "Saved. Sign-up uses this code now.");
  };

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="signup-code-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>Sign-up access code</b>
            <small>What a new user types to create an account</small>
          </span>
          <span className={styles.value}>{STATE_TEXT[data.status]}</span>
          <span className={`${styles.status} ${signupOpen ? styles.up : styles.down}`}>{signupOpen ? "Sign-up open" : "Sign-up closed"}</span>
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <span className={styles.switchSpacer} aria-hidden="true" />
      </div>
      <div id="signup-code-panel" hidden={!open}>
        <form className={styles.body} onSubmit={save} noValidate>
          <Field
            id="signup-code-new"
            label="New access code"
            type="password"
            autoComplete="new-password"
            icon={<KeyIcon />}
            value={code}
            onChange={(next) => {
              setCode(next);
              setMessage(null);
            }}
            help={`At least ${PASSWORD_MIN_LENGTH} characters. ${STATE_HELP[data.status]}`}
          />
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span />}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.signupCode.close, {}, "Sign-up is closed.")} disabled={busy || data.status === "closed"}>Close sign-up</button>
              <button type="button" className={styles.secondary} onClick={() => void send(ENDPOINTS.signupCode.reset, {}, "Back to the server setting.")} disabled={busy || !data.customised}>Use server setting</button>
              <button type="submit" className={styles.primary} disabled={busy || !valid}>{busy ? "Saving…" : "Save code"}</button>
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
