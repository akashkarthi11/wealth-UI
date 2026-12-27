"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { indstocksSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { IndstocksStatus } from "@/lib/types";
import type { ApiState } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import DisconnectControls from "./DisconnectControls";
import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LockIcon, PulseIcon } from "./icons";
import StateMessage from "./StateMessage";

type Message = { ok: boolean; text: string } | null;

// A saved token shows as dots; the real value never reaches the browser. Only a token the user typed is sent.
const MASK = "••••••••••••";

// Where INDstocks makes the access token and sets up the TOTP.
const TOKENS_PAGE = "https://www.indstocks.com/app/api-trading/access-tokens";

// The signed-in user's own INDstocks API token (generated at indstocks.com, API section). Kept encrypted on the server and never shown again; saving a new one replaces it.
export default function IndstocksCard({ status }: { status: ApiState<IndstocksStatus> }) {
  const { data, loading, error, reload } = status;
  const [token, setToken] = useState("");
  const [clientId, setClientId] = useState("");
  const [mpin, setMpin] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    if (data) {
      setToken(data.tokenSet ? MASK : "");
      setClientId(data.clientIdSet ? MASK : "");
      setMpin(data.mpinSet ? MASK : "");
      setTotpSecret(data.totpSet ? MASK : "");
    }
  }, [data]);

  if (loading && !data) return <StateMessage kind="loading" text="Checking INDstocks…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "INDstocks could not be loaded."} onRetry={reload} />;

  const typed = (value: string) => value.trim() !== "" && value !== MASK;
  const entered = typed(token) || typed(clientId) || typed(mpin) || typed(totpSecret);
  const summary = indstocksSummary(data);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entered || busy) return;
    setBusy("save");
    setMessage(null);
    const result = await apiPost<IndstocksStatus>(ENDPOINTS.indstocks.save, { token: typed(token) ? token.trim() : "", clientId: typed(clientId) ? clientId.trim() : "", mpin: typed(mpin) ? mpin.trim() : "", totpSecret: typed(totpSecret) ? totpSecret.trim() : "" });
    setBusy("");
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    const done = result.data;
    if (done?.autoSignIn && done.status === "failed") {
      setMessage({ ok: false, text: "Saved, but INDstocks refused the automatic sign-in. Check the Client ID, MPIN and TOTP secret and save them again." });
    } else if (done?.autoSignIn && done.status === "ok") {
      setMessage({ ok: true, text: "Saved. Signed in to INDstocks. It will sign in by itself each day." });
    } else {
      setMessage({ ok: true, text: "Saved. You can test it now." });
    }
    reload();
  }

  async function test() {
    setBusy("test");
    setMessage(null);
    const result = await apiPost<IndstocksStatus>(ENDPOINTS.indstocks.test);
    setBusy("");
    setMessage(result.ok ? (result.data?.status === "ok" ? { ok: true, text: `INDstocks accepted the token. ${result.data?.fetchNote ?? "Done"}. See Investments.` } : { ok: false, text: result.data?.fetchNote ?? "INDstocks refused the token. Save a new token, or save the Client ID, MPIN and TOTP secret for the automatic sign-in." }) : { ok: false, text: result.error });
    reload();
  }

  async function remove() {
    setBusy("remove");
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.indstocks.remove);
    setBusy("");
    setConfirming(false);
    setMessage(result.ok ? { ok: true, text: "Your INDstocks token is removed." } : { ok: false, text: result.error });
    reload();
  }

  return (
    <ConnectionPanel
      title="INDstocks"
      hint="Fetches your holdings from INDstocks (Indian and US shares, no cash). Read-only: it can never place an order. Your details are saved encrypted and never shown again."
      state={summary.state}
      syncedAt={summary.syncedAt}
      message={message}
    >
      {!data.providerOn ? <p className={cardStyles.hintText}>Ask the owner to switch this on. You can still save your token.</p> : null}
      <p className={styles.note}>{data.fetchAt ? `Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}` : data.checkedAt ? `Last checked ${formatStamp(data.checkedAt)}.` : "No holdings fetched yet."}</p>
      <form className={styles.form} onSubmit={save} noValidate>
        <div className={styles.full}>
          <Field
            id="indstocks-token"
            label="Access token"
            type="password"
            autoComplete="new-password"
            maxLength={500}
            selectOnFocus
            icon={<LockIcon />}
            value={token}
            onChange={(next) => { setToken(next); setMessage(null); }}
            help={data.tokenSet ? "Saved. Paste a new token to replace it; leave it to keep it." : "No token saved yet. In your INDstocks account, create an access token and paste it here."}
          />
        </div>
        <div className={styles.full}>
          <a className={cardStyles.secondary} href={TOKENS_PAGE} target="_blank" rel="noopener noreferrer">Get token</a>
        </div>
        <div className={styles.full}>
          <p className={cardStyles.hintText}>
            Automatic sign-in (optional): on indstocks.com open API trading, Access tokens, and press Setup TOTP. Copy the secret key it shows (it is shown only once), then save your Client ID, your MPIN and that secret here.
            The server then makes a new token by itself every morning. Do not make tokens by hand afterwards: each new token cancels the one before. A wrong value stops the automatic sign-in until you save them again.
          </p>
        </div>
        <Field id="indstocks-client" label="Client ID" type="password" autoComplete="off" maxLength={200} selectOnFocus icon={<LockIcon />} value={clientId}
          onChange={(next) => { setClientId(next); setMessage(null); }} help={data.clientIdSet ? "Saved. Type a new one to replace it." : "Shown on the Access tokens page after TOTP is set up."} />
        <Field id="indstocks-mpin" label="MPIN" type="password" autoComplete="new-password" inputMode="numeric" maxLength={8} selectOnFocus icon={<LockIcon />} value={mpin}
          onChange={(next) => { setMpin(next); setMessage(null); }} help={data.mpinSet ? "Saved. Type a new one to replace it." : "The MPIN of your INDstocks account."} />
        <Field id="indstocks-totp" label="TOTP secret" type="password" autoComplete="new-password" maxLength={140} selectOnFocus icon={<LockIcon />} value={totpSecret}
          onChange={(next) => { setTotpSecret(next); setMessage(null); }} help={data.totpSet ? "Saved. Type a new one to replace it." : "The secret key (letters and digits), not the 6-digit code that changes."} />
        <div className={`${styles.footer} ${styles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{entered ? "You have an unsaved token." : ""}</span>}
          <span className={styles.buttons}>
            <DisconnectControls confirming={confirming} onAsk={() => setConfirming(true)} onKeep={() => setConfirming(false)} onRemove={remove} removing={busy === "remove"} canRemove={data.tokenSet || data.clientIdSet || data.mpinSet || data.totpSet} disabled={busy !== ""}>
              <button type="button" className={cardStyles.secondary} onClick={test} disabled={busy !== "" || entered || !(data.tokenSet || data.autoSignIn)}><PulseIcon /> {busy === "test" ? "Fetching…" : "Test and fetch"}</button>
              <button type="submit" className={cardStyles.primary} disabled={busy !== "" || !entered}>{busy === "save" ? "Saving…" : "Save"}</button>
            </DisconnectControls>
          </span>
        </div>
      </form>
    </ConnectionPanel>
  );
}
