"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { angelOneSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { BrokerUserStatus } from "@/lib/types";
import type { ApiState } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import DisconnectControls from "./DisconnectControls";
import Field from "./Field";
import styles from "./GmailAppCard.module.css";
import { LockIcon, PulseIcon, UserIcon } from "./icons";
import StateMessage from "./StateMessage";

type Message = { ok: boolean; text: string } | null;

type Values = { apiKey: string; clientCode: string; pin: string; totpSecret: string; macAddress: string };
const NONE: Values = { apiKey: "", clientCode: "", pin: "", totpSecret: "", macAddress: "" };

// A saved value is loaded once from the server into its box (secret boxes show dots until the eye is pressed). Only a box the user changed is sent.
// Until the values arrive, or if they cannot be loaded, a saved box shows dots and a blank one keeps what is saved.
const MASK = "••••••••••";

// The signed-in user's own Angel One login (API key, client code, PIN, TOTP secret, MAC address). Kept encrypted on the server; the eye on a box shows the real saved value.
// Fetching the holdings is on To review > From Angel One.
export default function AngelOneCard({ status }: { status: ApiState<BrokerUserStatus> }) {
  const { data, loading, error, reload } = status;
  const [apiKey, setApiKey] = useState("");
  const [clientCode, setClientCode] = useState("");
  const [pin, setPin] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [macAddress, setMacAddress] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const loaded = useRef<Values>(NONE);

  useEffect(() => {
    if (!data) return;
    let current = true;
    const start: Values = { apiKey: data.apiKeySet ? MASK : "", clientCode: data.clientCodeSet ? MASK : "", pin: data.pinSet ? MASK : "", totpSecret: data.totpSet ? MASK : "", macAddress: data.macSet ? MASK : "" };
    const apply = (values: Values) => {
      loaded.current = values;
      setApiKey(values.apiKey);
      setClientCode(values.clientCode);
      setPin(values.pin);
      setTotpSecret(values.totpSecret);
      setMacAddress(values.macAddress);
    };
    apply(start);
    if (data.apiKeySet || data.clientCodeSet || data.pinSet || data.totpSet || data.macSet) {
      apiPost<Partial<Values>>(ENDPOINTS.broker.values).then((result) => {
        if (!current || !result.ok || !result.data) return;
        const real = result.data;
        apply({ apiKey: real.apiKey ?? "", clientCode: real.clientCode ?? "", pin: real.pin ?? "", totpSecret: real.totpSecret ?? "", macAddress: real.macAddress ?? "" });
      });
    }
    return () => { current = false; };
  }, [data]);

  if (loading && !data) return <StateMessage kind="loading" text="Checking Angel One…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Angel One could not be loaded."} onRetry={reload} />;

  const isNew = (value: string, key: keyof Values) => value !== "" && value !== loaded.current[key];
  const changed = isNew(apiKey, "apiKey") || isNew(clientCode, "clientCode") || isNew(pin, "pin") || isNew(totpSecret, "totpSecret") || isNew(macAddress, "macAddress");
  const summary = angelOneSummary(data);
  const saved = (flag: boolean) => (flag ? "Saved. Press the eye to see it, or type a new value to replace it." : "Not saved yet.");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || busy) return;
    setBusy("save");
    setMessage(null);
    const result = await apiPost<BrokerUserStatus>(ENDPOINTS.broker.save, {
      apiKey: isNew(apiKey, "apiKey") ? apiKey : "",
      clientCode: isNew(clientCode, "clientCode") ? clientCode : "",
      pin: isNew(pin, "pin") ? pin : "",
      totpSecret: isNew(totpSecret, "totpSecret") ? totpSecret : "",
      macAddress: isNew(macAddress, "macAddress") ? macAddress : "",
    });
    setBusy("");
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setMessage({ ok: true, text: result.data?.saved ? "Saved. You can test it now, and fetch your holdings in To review > From Angel One." : "Saved. Some login values are still missing." });
    reload();
  }

  async function test() {
    setBusy("test");
    setMessage(null);
    const result = await apiPost<BrokerUserStatus>(ENDPOINTS.broker.test);
    setBusy("");
    setMessage(result.ok ? (result.data?.status === "ok" ? { ok: true, text: "Angel One accepted the sign-in." } : { ok: false, text: "Angel One did not accept the sign-in. Check the values." }) : { ok: false, text: result.error });
    reload();
  }

  async function remove() {
    setBusy("remove");
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.broker.remove);
    setBusy("");
    setConfirming(false);
    setMessage(result.ok ? { ok: true, text: "Your Angel One login is removed." } : { ok: false, text: result.error });
    reload();
  }

  return (
    <ConnectionPanel
      title="Angel One"
      hint="Fetches your holdings and cash from Angel One. Read-only: it can never place an order. Your details are saved encrypted; press the eye on a box to see the saved value."
      state={summary.state}
      syncedAt={summary.syncedAt}
      message={message}
    >
      {!data.providerOn ? <p className={cardStyles.hintText}>Ask the owner to switch this on. You can still save your details.</p> : null}
      <p className={styles.note}>
        {data.checkedAt ? `Last checked ${formatStamp(data.checkedAt)}.` : "Not checked since it was last changed."}
        {data.fetchAt ? ` Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}` : ""}
      </p>
      <details className={styles.note}>
        <summary>Where do I find these?</summary>
        <ol>
          <li>App key: in your Angel One SmartAPI account, create an app (read-only is enough) and copy its API key.</li>
          <li>Client code and PIN: the login id and trading PIN you use in the Angel One app.</li>
          <li>Authenticator secret: switch on TOTP in your Angel One SmartAPI account and copy the secret key shown beside the QR code.</li>
          <li>MAC address: the hardware ID of your phone or computer, like 1A:2B:3C:4D:5E:6F; use the one you gave when you created the app.</li>
        </ol>
      </details>
      <form className={styles.form} onSubmit={save} noValidate>
        <Field id="broker-api-key" selectOnFocus label="App key" type="password" autoComplete="new-password" icon={<LockIcon />} value={apiKey} onChange={(next) => { setApiKey(next); setMessage(null); }} help={saved(data.apiKeySet)} />
        <Field id="broker-client-code" selectOnFocus label="Client code" type="text" autoComplete="off" icon={<UserIcon />} value={clientCode} onChange={(next) => { setClientCode(next); setMessage(null); }} help={`${saved(data.clientCodeSet)} Your Angel One login id, for example A123456.`} />
        <Field id="broker-pin" selectOnFocus label="PIN" type="password" autoComplete="new-password" icon={<LockIcon />} value={pin} onChange={(next) => { setPin(next); setMessage(null); }} help={`${saved(data.pinSet)} Your trading PIN.`} />
        <Field id="broker-totp" selectOnFocus label="Authenticator secret" type="password" autoComplete="new-password" icon={<LockIcon />} value={totpSecret} onChange={(next) => { setTotpSecret(next); setMessage(null); }} help={`${saved(data.totpSet)} The secret key shown when you set up the authenticator, not the 6-digit code.`} />
        <Field id="broker-mac" selectOnFocus label="MAC address" type="text" autoComplete="off" icon={<UserIcon />} value={macAddress} onChange={(next) => { setMacAddress(next); setMessage(null); }} help={`${saved(data.macSet)} The MAC address is the hardware ID of the phone or computer you use, written like 1A:2B:3C:4D:5E:6F. Enter the one you gave Angel One when you created your app.`} />
        <div className={`${styles.footer} ${styles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
          <span className={styles.buttons}>
            <DisconnectControls
              confirming={confirming}
              onAsk={() => setConfirming(true)}
              onKeep={() => setConfirming(false)}
              onRemove={remove}
              removing={busy === "remove"}
              canRemove={data.apiKeySet || data.clientCodeSet || data.pinSet || data.totpSet || data.macSet}
              disabled={busy !== ""}
            >
              <button type="button" className={cardStyles.secondary} onClick={test} disabled={busy !== "" || changed || !data.saved}><PulseIcon /> {busy === "test" ? "Testing…" : "Test"}</button>
              {changed || !data.saved ? <small className={cardStyles.hintText}>Save first, then Test</small> : null}
              <button type="submit" className={cardStyles.primary} disabled={busy !== "" || !changed}>{busy === "save" ? "Saving…" : "Save"}</button>
            </DisconnectControls>
          </span>
        </div>
      </form>
    </ConnectionPanel>
  );
}
