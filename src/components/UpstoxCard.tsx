"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { upstoxSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { UpstoxStatus } from "@/lib/types";
import type { ApiState } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import DisconnectControls from "./DisconnectControls";
import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LinkIcon, LockIcon, PulseIcon } from "./icons";
import StateMessage from "./StateMessage";

type Message = { ok: boolean; text: string } | null;

// A saved value shows as dots; the real one never reaches the browser. Only what the user typed is sent.
const MASK = "••••••••••••";

// Where Upstox sets up the authenticator code and shows its setup key.
const TOTP_PAGE = "https://account.upstox.com/totp";
// The sign-in address carries state=upstox, so only a return that Upstox made for this card is used.
const STATE = "upstox";

// The user's own Upstox connection (read-only): saves the api key, secret and redirect URL, then a daily Upstox sign-in
// returns here with a code in the address; the card exchanges it and can fetch the holdings. With the key, PIN and TOTP secret saved
// the server signs in by itself each day instead. Status comes from the parent.
export default function UpstoxCard({ status }: { status: ApiState<UpstoxStatus> }) {
  const { data, loading, error, reload } = status;
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [pin, setPin] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [copied, setCopied] = useState(false);
  const exchanged = useRef(false);
  const thisPage = typeof window === "undefined" ? "/my-connections" : `${window.location.origin}/my-connections`;

  useEffect(() => {
    if (!data) return;
    setApiKey(data.apiKeySet ? MASK : "");
    setApiSecret(data.secretSet ? MASK : "");
    setPin(data.pinSet ? MASK : "");
    setTotpSecret(data.totpSet ? MASK : "");
    setRedirectUri(data.redirectUri ?? thisPage);
  }, [data]);

  async function signIn(code: string) {
    setBusy("session");
    setMessage(null);
    const result = await apiPost<UpstoxStatus>(ENDPOINTS.upstox.session, { code });
    setBusy("");
    setPasted("");
    setMessage(result.ok ? { ok: true, text: "Signed in to Upstox for today. You can fetch your holdings now." } : { ok: false, text: result.error });
    reload();
  }

  // Back from Upstox: the address carries the code of this sign-in. It is used once and taken out of the address.
  useEffect(() => {
    if (exchanged.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (!code || params.get("state") !== STATE) return;
    exchanged.current = true;
    ["code", "state"].forEach((name) => params.delete(name));
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    void signIn(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !data) return <StateMessage kind="loading" text="Checking Upstox…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Upstox could not be loaded."} onRetry={reload} />;

  const keyEntered = apiKey.trim() !== "" && apiKey !== MASK;
  const secretEntered = apiSecret.trim() !== "" && apiSecret !== MASK;
  const redirectEntered = redirectUri.trim() !== "" && redirectUri.trim() !== (data.redirectUri ?? "");
  const pinEntered = pin.trim() !== "" && pin !== MASK;
  const totpEntered = totpSecret.trim() !== "" && totpSecret !== MASK;
  // A redirect URL not saved yet is the suggested one (this page): it is saved together with the keys, so it alone does not count as a change.
  const entered = keyEntered || secretEntered || pinEntered || totpEntered || (!!data.redirectUri && redirectEntered);
  const ready = (data.apiKeySet && data.secretSet && !!data.redirectUri) || data.autoSignIn;
  const summary = upstoxSummary(data);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entered || busy) return;
    setBusy("save");
    setMessage(null);
    const result = await apiPost<UpstoxStatus>(ENDPOINTS.upstox.save, {
      apiKey: keyEntered ? apiKey.trim() : "",
      apiSecret: secretEntered ? apiSecret.trim() : "",
      redirectUri: redirectEntered ? redirectUri.trim() : "",
      pin: pinEntered ? pin.trim() : "",
      totpSecret: totpEntered ? totpSecret.trim() : "",
    });
    setBusy("");
    const autoFailed = result.ok && (pinEntered || totpEntered) && result.data?.status === "failed";
    if (autoFailed) {
      setMessage({ ok: false, text: `Saved, but ${result.data?.fetchNote ?? "Upstox refused the automatic sign-in."}` });
    } else if (result.ok && result.data?.signedIn && result.data.autoSignIn) {
      setMessage({ ok: true, text: "Saved. Signed in to Upstox for today. It will sign in by itself each day." });
    } else {
      setMessage(result.ok ? { ok: true, text: result.data?.autoSignIn ? "Saved." : "Saved. Now sign in to Upstox." } : { ok: false, text: result.error });
    }
    reload();
  }

  async function copyRedirect() {
    try {
      await navigator.clipboard.writeText(redirectUri.trim() || thisPage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage({ ok: false, text: "Copying is not allowed here. Select the address and copy it." });
    }
  }

  async function fetchNow() {
    setBusy("fetch");
    setMessage(null);
    const result = await apiPost<UpstoxStatus>(ENDPOINTS.upstox.fetch);
    setBusy("");
    setMessage(result.ok ? { ok: true, text: `Fetched: ${result.data?.fetchNote ?? "done"}. See Investments.` } : { ok: false, text: result.error });
    reload();
  }

  // Test: signs in with the saved key, PIN and TOTP secret now and reads the holdings; a refusal shows Upstox's answer.
  async function testNow() {
    setBusy("test");
    setMessage(null);
    const result = await apiPost<UpstoxStatus>(ENDPOINTS.upstox.fetch);
    setBusy("");
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
    } else if (result.data?.status === "failed") {
      setMessage({ ok: false, text: result.data.fetchNote ?? "Upstox refused the sign-in." });
    } else {
      setMessage({ ok: true, text: `Upstox accepted the sign-in. ${result.data?.fetchNote ?? ""}`.trim() });
    }
    reload();
  }

  async function remove() {
    setBusy("remove");
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.upstox.remove);
    setBusy("");
    setConfirming(false);
    setMessage(result.ok ? { ok: true, text: "Your Upstox keys are removed. The holdings already fetched stay." } : { ok: false, text: result.error });
    reload();
  }

  return (
    <ConnectionPanel
      title="Upstox"
      hint="Fetches your holdings and cash from Upstox. Read-only: it can never place an order. Your app details are saved encrypted and never shown again."
      state={summary.state}
      syncedAt={summary.syncedAt}
      message={message}
    >
      {!data.providerOn ? <p className={cardStyles.hintText}>Ask the owner to switch this on. You can still save your details.</p> : null}
      <p className={styles.note}>{data.fetchAt ? `Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}` : "No holdings fetched yet."}</p>
      <form className={styles.form} onSubmit={save} noValidate>
        {!ready ? (
          <div className={styles.full}>
            <ol className={cardStyles.hintText}>
              <li>In your Upstox developer account, create an app. When it asks for the return address, use the address below.</li>
              <li>Upstox then shows the app's key and secret. Paste them here and press Save.</li>
              <li>Choose Sign in to Upstox. You come back to this page and it signs you in by itself.</li>
            </ol>
          </div>
        ) : null}
        <Field id="upstox-key" label="App key" type="password" autoComplete="off" maxLength={200} selectOnFocus icon={<LockIcon />} value={apiKey}
          onChange={(next) => { setApiKey(next); setMessage(null); }} help={data.apiKeySet ? "Saved. Type a new one to replace it." : "From your Upstox app."} />
        <Field id="upstox-secret" label="App secret" type="password" autoComplete="new-password" maxLength={200} selectOnFocus icon={<LockIcon />} value={apiSecret}
          onChange={(next) => { setApiSecret(next); setMessage(null); }} help={data.secretSet ? "Saved. Type a new one to replace it." : "From your Upstox app."} />
        <div className={styles.full}>
          <p className={cardStyles.hintText}>
            Automatic sign-in (optional): save your app key, your Upstox PIN and the TOTP secret (the setup key shown when you turned on the authenticator code) and the server signs in to Upstox by itself every morning.
            They are saved encrypted and never shown again. A wrong PIN or secret stops the automatic sign-in until you save them again.
          </p>
        </div>
        <div className={styles.full}>
          <a className={cardStyles.secondary} href={TOTP_PAGE} target="_blank" rel="noopener noreferrer">Set up TOTP at Upstox</a>
        </div>
        <Field id="upstox-pin" label="Upstox PIN" type="password" autoComplete="new-password" inputMode="numeric" maxLength={8} selectOnFocus icon={<LockIcon />} value={pin}
          onChange={(next) => { setPin(next); setMessage(null); }} help={data.pinSet ? "Saved. Type a new one to replace it." : "The PIN you use to sign in to Upstox (4 to 8 digits)."} />
        <Field id="upstox-totp" label="TOTP secret" type="password" autoComplete="new-password" maxLength={140} selectOnFocus icon={<LockIcon />} value={totpSecret}
          onChange={(next) => { setTotpSecret(next); setMessage(null); }} help={data.totpSet ? "Saved. Type a new one to replace it." : "The setup key (letters and digits), not the 6-digit code that changes."} />
        <Field id="upstox-redirect" label="Return address" type="text" autoComplete="off" maxLength={300} icon={<LinkIcon />} value={redirectUri}
          onChange={(next) => { setRedirectUri(next); setMessage(null); }} help="Give Upstox exactly this address as the app's return address (it is this page). It must match what is registered in your Upstox app." />
        <div className={styles.full}>
          <button type="button" className={cardStyles.secondary} onClick={() => void copyRedirect()}>{copied ? "Copied" : "Copy the return address"}</button>
        </div>
        <div className={styles.full}>
          <p className={cardStyles.hintText}>
            Upstox ends every sign-in at 3:30 in the morning, so you sign in once on each day you fetch. After signing in at Upstox you come back to this page and it signs you in by itself.
          </p>
        </div>
        {ready ? (
          <div className={`${styles.full} ${styles.buttons}`}>
            {data.loginUrl ? <a className={cardStyles.secondary} href={data.loginUrl}>{data.signedIn ? "Sign in again" : "Sign in to Upstox"}</a> : null}
            <button type="button" className={cardStyles.secondary} onClick={fetchNow} disabled={busy !== "" || !data.signedIn || entered}>{busy === "fetch" ? "Fetching…" : "Fetch holdings"}</button>
          </div>
        ) : null}
        {ready && !data.signedIn ? (
          <div className={styles.full}>
            <Field id="upstox-token" label="Or paste the address Upstox sent you back to" type="text" autoComplete="off" maxLength={2000} icon={<LockIcon />} value={pasted}
              onChange={(next) => { setPasted(next); setMessage(null); }} help="Use this if the page did not sign you in by itself: paste the whole address." />
            <button type="button" className={cardStyles.secondary} onClick={() => void signIn(pasted.trim())} disabled={busy !== "" || pasted.trim() === ""}>{busy === "session" ? "Signing in…" : "Use this"}</button>
          </div>
        ) : null}
        <div className={`${styles.footer} ${styles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{entered ? "You have unsaved changes." : ""}</span>}
          <span className={styles.buttons}>
            <DisconnectControls confirming={confirming} onAsk={() => setConfirming(true)} onKeep={() => setConfirming(false)} onRemove={remove} removing={busy === "remove"} canRemove={data.apiKeySet || data.secretSet || data.pinSet} disabled={busy !== ""}>
              <button type="button" className={cardStyles.secondary} onClick={testNow} disabled={busy !== "" || entered || !(data.apiKeySet && data.pinSet && data.totpSet)}><PulseIcon /> {busy === "test" ? "Testing…" : "Test"}</button>
              <button type="submit" className={cardStyles.primary} disabled={busy !== "" || !entered}>{busy === "save" ? "Saving…" : "Save"}</button>
            </DisconnectControls>
          </span>
        </div>
      </form>
    </ConnectionPanel>
  );
}
