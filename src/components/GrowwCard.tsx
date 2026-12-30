"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { growwSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { GrowwStatus } from "@/lib/types";
import type { ApiState } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import DisconnectControls from "./DisconnectControls";
import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LockIcon, PulseIcon } from "./icons";
import StateMessage from "./StateMessage";

type Message = { ok: boolean; text: string } | null;

// A saved value shows as dots; the real value never reaches the browser. Only a value the user typed is sent.
const MASK = "••••••••••••";

// Where Groww makes the API key and the TOTP secret.
const KEYS_PAGE = "https://groww.in/trade-api/api-keys";

// The signed-in user's own Groww details (Trading API, made at Groww Cloud). Kept encrypted on the server and never shown again; saving a new one replaces it.
export default function GrowwCard({ status }: { status: ApiState<GrowwStatus> }) {
  const { data, loading, error, reload } = status;
  const [token, setToken] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    if (data) {
      setToken(data.tokenSet ? MASK : "");
      setApiKey(data.apiKeySet ? MASK : "");
      setTotpSecret(data.totpSet ? MASK : "");
    }
  }, [data]);

  if (loading && !data) return <StateMessage kind="loading" text="Checking Groww…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Groww could not be loaded."} onRetry={reload} />;

  const typed = (value: string) => value.trim() !== "" && value !== MASK;
  const entered = typed(token) || typed(apiKey) || typed(totpSecret);
  const summary = growwSummary(data);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entered || busy) return;
    setBusy("save");
    setMessage(null);
    const result = await apiPost<GrowwStatus>(ENDPOINTS.groww.save, { token: typed(token) ? token.trim() : "", apiKey: typed(apiKey) ? apiKey.trim() : "", totpSecret: typed(totpSecret) ? totpSecret.trim() : "" });
    setBusy("");
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    const done = result.data;
    if (done?.autoSignIn && done.status === "failed") {
      setMessage({ ok: false, text: "Saved, but Groww refused the automatic sign-in. Check the API key and TOTP secret, and the approval on Groww Cloud, then save them again." });
    } else if (done?.autoSignIn && done.status === "ok") {
      setMessage({ ok: true, text: "Saved. Signed in to Groww. It will sign in by itself each day." });
    } else {
      setMessage({ ok: true, text: "Saved. You can test it now." });
    }
    reload();
  }

  async function test() {
    setBusy("test");
    setMessage(null);
    const result = await apiPost<GrowwStatus>(ENDPOINTS.groww.test);
    setBusy("");
    setMessage(result.ok ? (result.data?.status === "ok" ? { ok: true, text: `Groww accepted the token. ${result.data?.fetchNote ?? "Done"}. See Investments.` } : { ok: false, text: result.data?.fetchNote ?? "Groww refused the token. Save a new token, or save the API key and TOTP secret for the automatic sign-in." }) : { ok: false, text: result.error });
    reload();
  }

  async function remove() {
    setBusy("remove");
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.groww.remove);
    setBusy("");
    setConfirming(false);
    setMessage(result.ok ? { ok: true, text: "Your Groww details are removed." } : { ok: false, text: result.error });
    reload();
  }

  return (
    <ConnectionPanel
      title="Groww"
      hint="Fetches your holdings from Groww (Indian shares, no cash). Read-only: it can never place an order. Your details are saved encrypted and never shown again."
      state={summary.state}
      syncedAt={summary.syncedAt}
      message={message}
    >
      {!data.providerOn ? <p className={cardStyles.hintText}>Ask the owner to switch this on. You can still save your details.</p> : null}
      <p className={styles.note}>{data.fetchAt ? `Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}` : data.checkedAt ? `Last checked ${formatStamp(data.checkedAt)}.` : "No holdings fetched yet."}</p>
      <form className={styles.form} onSubmit={save} noValidate>
        <div className={styles.full}>
          <p className={cardStyles.hintText}>
            Needs the Groww Trading API (a paid subscription). On Groww Cloud open API keys, create a TOTP token and copy its secret key (it is shown only once), then save the API key and that secret here.
            The server then makes the day&apos;s token by itself. Groww may ask you to approve the key on Groww Cloud each day; a wrong value stops the automatic sign-in until you save them again.
          </p>
        </div>
        <div className={styles.full}>
          <a className={cardStyles.secondary} href={KEYS_PAGE} target="_blank" rel="noopener noreferrer">Get API key</a>
        </div>
        <Field id="groww-api-key" label="API key" type="password" autoComplete="new-password" maxLength={2000} selectOnFocus icon={<LockIcon />} value={apiKey}
          onChange={(next) => { setApiKey(next); setMessage(null); }} help={data.apiKeySet ? "Saved. Type a new one to replace it." : "The TOTP token (API key) shown on Groww Cloud."} />
        <Field id="groww-totp" label="TOTP secret" type="password" autoComplete="new-password" maxLength={140} selectOnFocus icon={<LockIcon />} value={totpSecret}
          onChange={(next) => { setTotpSecret(next); setMessage(null); }} help={data.totpSet ? "Saved. Type a new one to replace it." : "The secret key (letters and digits), not the 6-digit code that changes."} />
        <div className={styles.full}>
          <Field
            id="groww-token"
            label="Access token (optional)"
            type="password"
            autoComplete="new-password"
            maxLength={2000}
            selectOnFocus
            icon={<LockIcon />}
            value={token}
            onChange={(next) => { setToken(next); setMessage(null); }}
            help={data.tokenSet ? "Saved. Paste a new token to replace it; leave it to keep it." : "Only if you make the day's token yourself; the automatic sign-in makes it for you."}
          />
        </div>
        <div className={`${styles.footer} ${styles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{entered ? "You have unsaved details." : ""}</span>}
          <span className={styles.buttons}>
            <DisconnectControls confirming={confirming} onAsk={() => setConfirming(true)} onKeep={() => setConfirming(false)} onRemove={remove} removing={busy === "remove"} canRemove={data.tokenSet || data.apiKeySet || data.totpSet} disabled={busy !== ""}>
              <button type="button" className={cardStyles.secondary} onClick={test} disabled={busy !== "" || entered || !(data.tokenSet || data.autoSignIn)}><PulseIcon /> {busy === "test" ? "Fetching…" : "Test and fetch"}</button>
              <button type="submit" className={cardStyles.primary} disabled={busy !== "" || !entered}>{busy === "save" ? "Saving…" : "Save"}</button>
            </DisconnectControls>
          </span>
        </div>
      </form>
    </ConnectionPanel>
  );
}
