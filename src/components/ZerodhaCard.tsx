"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { zerodhaSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { ZerodhaStatus } from "@/lib/types";
import type { ApiState } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import DisconnectControls from "./DisconnectControls";
import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LockIcon } from "./icons";
import StateMessage from "./StateMessage";

type Message = { ok: boolean; text: string } | null;

// A saved value shows as dots; the real one never reaches the browser. Only what the user typed is sent.
const MASK = "••••••••••••";

// The signed-in user's own Zerodha connection (Kite Connect, read-only). The user makes an app at developers.kite.trade and saves its api key and api secret here. Zerodha has no sign-in a
// server can do alone: once a day the user signs in at Zerodha, which sends them back to this page with a request token in the address; the card exchanges it and can then fetch the holdings.
export default function ZerodhaCard({ status }: { status: ApiState<ZerodhaStatus> }) {
  const { data, loading, error, reload } = status;
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const exchanged = useRef(false);

  useEffect(() => {
    if (!data) return;
    setApiKey(data.apiKeySet ? MASK : "");
    setApiSecret(data.secretSet ? MASK : "");
  }, [data]);

  async function signIn(requestToken: string) {
    setBusy("session");
    setMessage(null);
    const result = await apiPost<ZerodhaStatus>(ENDPOINTS.zerodha.session, { requestToken });
    setBusy("");
    setPasted("");
    setMessage(result.ok ? { ok: true, text: "Signed in to Zerodha for today. You can fetch your holdings now." } : { ok: false, text: result.error });
    reload();
  }

  // Back from Zerodha: the address carries the request token of this sign-in. It is used once and taken out of the address.
  useEffect(() => {
    if (exchanged.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("request_token");
    if (!token) return;
    exchanged.current = true;
    ["request_token", "action", "status", "type"].forEach((name) => params.delete(name));
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    void signIn(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !data) return <StateMessage kind="loading" text="Checking Zerodha…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Zerodha could not be loaded."} onRetry={reload} />;

  const keyEntered = apiKey.trim() !== "" && apiKey !== MASK;
  const secretEntered = apiSecret.trim() !== "" && apiSecret !== MASK;
  const entered = keyEntered || secretEntered;
  const ready = data.apiKeySet && data.secretSet;
  const summary = zerodhaSummary(data);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entered || busy) return;
    setBusy("save");
    setMessage(null);
    const result = await apiPost<ZerodhaStatus>(ENDPOINTS.zerodha.save, { apiKey: keyEntered ? apiKey.trim() : "", apiSecret: secretEntered ? apiSecret.trim() : "" });
    setBusy("");
    setMessage(result.ok ? { ok: true, text: "Saved. Now sign in to Zerodha." } : { ok: false, text: result.error });
    reload();
  }

  async function fetchNow() {
    setBusy("fetch");
    setMessage(null);
    const result = await apiPost<ZerodhaStatus>(ENDPOINTS.zerodha.fetch);
    setBusy("");
    setMessage(result.ok ? { ok: true, text: `Fetched: ${result.data?.fetchNote ?? "done"}. See Investments.` } : { ok: false, text: result.error });
    reload();
  }

  async function remove() {
    setBusy("remove");
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.zerodha.remove);
    setBusy("");
    setConfirming(false);
    setMessage(result.ok ? { ok: true, text: "Your Zerodha keys are removed. The holdings already fetched stay." } : { ok: false, text: result.error });
    reload();
  }

  return (
    <ConnectionPanel
      title="Zerodha"
      hint="Fetches your holdings and cash from Zerodha. Read-only: it can never place an order. Your app details are saved encrypted and never shown again."
      state={summary.state}
      syncedAt={summary.syncedAt}
      message={message}
    >
      {!data.providerOn ? <p className={cardStyles.hintText}>Ask the owner to switch this on. You can still save your details.</p> : null}
      <p className={styles.note}>{data.fetchAt ? `Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}` : "No holdings fetched yet."}</p>
      <form className={styles.form} onSubmit={save} noValidate>
        <Field id="zerodha-key" label="App key" type="password" autoComplete="off" maxLength={200} selectOnFocus icon={<LockIcon />} value={apiKey}
          onChange={(next) => { setApiKey(next); setMessage(null); }} help={data.apiKeySet ? "Saved. Type a new one to replace it." : "From your Zerodha app."} />
        <Field id="zerodha-secret" label="App secret" type="password" autoComplete="new-password" maxLength={200} selectOnFocus icon={<LockIcon />} value={apiSecret}
          onChange={(next) => { setApiSecret(next); setMessage(null); }} help={data.secretSet ? "Saved. Type a new one to replace it." : "From your Zerodha app."} />
        <div className={styles.full}>
          <p className={cardStyles.hintText}>
            In your Zerodha app, set the return address to this page ({typeof window === "undefined" ? "/my-connections" : `${window.location.origin}/my-connections`}). Zerodha ends every sign-in at 6 in the morning, so you sign in once on each day you fetch.
          </p>
        </div>
        {ready ? (
          <div className={`${styles.full} ${styles.buttons}`}>
            {data.loginUrl ? <a className={cardStyles.secondary} href={data.loginUrl}>{data.signedIn ? "Sign in again" : "Sign in to Zerodha"}</a> : null}
            <button type="button" className={cardStyles.secondary} onClick={fetchNow} disabled={busy !== "" || !data.signedIn || entered}>{busy === "fetch" ? "Fetching…" : "Fetch holdings"}</button>
          </div>
        ) : null}
        {ready && !data.signedIn ? (
          <div className={styles.full}>
            <Field id="zerodha-token" label="Or paste the address Zerodha sent you back to" type="text" autoComplete="off" maxLength={2000} icon={<LockIcon />} value={pasted}
              onChange={(next) => { setPasted(next); setMessage(null); }} help="Use this if the page did not sign you in by itself: paste the whole address." />
            <button type="button" className={cardStyles.secondary} onClick={() => void signIn(pasted.trim())} disabled={busy !== "" || pasted.trim() === ""}>{busy === "session" ? "Signing in…" : "Use this"}</button>
          </div>
        ) : null}
        <div className={`${styles.footer} ${styles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{entered ? "You have unsaved keys." : ""}</span>}
          <span className={styles.buttons}>
            <DisconnectControls confirming={confirming} onAsk={() => setConfirming(true)} onKeep={() => setConfirming(false)} onRemove={remove} removing={busy === "remove"} canRemove={data.apiKeySet || data.secretSet} disabled={busy !== ""}>
              <button type="submit" className={cardStyles.primary} disabled={busy !== "" || !entered}>{busy === "save" ? "Saving…" : "Save"}</button>
            </DisconnectControls>
          </span>
        </div>
      </form>
    </ConnectionPanel>
  );
}
