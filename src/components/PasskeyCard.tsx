"use client";

import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { addPasskey, passkeysSupported } from "@/lib/passkey";
import type { Passkey, PasskeyList } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import Field from "./Field";
import formStyles from "./GmailAppCard.module.css";
import { LockIcon } from "./icons";
import Panel from "./Panel";

type Message = { ok: boolean; text: string } | null;

const LABEL_MAX = 40;
const SHOWN_DATE = (value: string | null) => (value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "never");

// The signed-in user's own passkeys: sign in with the device's fingerprint, face or PIN instead of the password.
export default function PasskeyCard() {
  const [items, setItems] = useState<Passkey[] | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(passkeysSupported());
    void apiPost<PasskeyList>(ENDPOINTS.passkeys.list).then((result) => {
      if (result.ok) setItems(result.data?.items ?? []);
      else setMessage({ ok: false, text: result.error });
    });
  }, []);

  async function add() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await addPasskey(label.trim() || "This device");
    setBusy(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setItems(result.items ?? []);
    setLabel("");
    setMessage({ ok: true, text: "Passkey added. You can now sign in with it." });
  }

  async function remove(id: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<PasskeyList>(ENDPOINTS.passkeys.remove, { id });
    setBusy(false);
    setConfirming(null);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setItems(result.data?.items ?? []);
    setMessage({ ok: true, text: "Passkey removed." });
  }

  return (
    <Panel title="Passkeys" hint="Sign in with this device's fingerprint, face or PIN, with no password typed. Your password keeps working.">
      <div className={formStyles.form}>
        {items === null ? null : items.length === 0 ? (
          <p className={`${cardStyles.hintText} ${formStyles.full}`}>No passkeys yet.</p>
        ) : (
          <ul className={formStyles.full} style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {items.map((item) => (
              <li key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <span>
                  <strong>{item.label}</strong>
                  <br />
                  <span className={cardStyles.hintText}>Added {SHOWN_DATE(item.createdAt)} · last used {SHOWN_DATE(item.lastUsedAt)}</span>
                </span>
                {confirming === item.id ? (
                  <span className={formStyles.buttons}>
                    <button type="button" className={cardStyles.primary} disabled={busy} onClick={() => void remove(item.id)}>Remove it</button>
                    <button type="button" disabled={busy} onClick={() => setConfirming(null)}>Keep</button>
                  </span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setConfirming(item.id)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {supported ? (
          <>
            <div className={formStyles.full}>
              <Field id="passkey-label" label="Name for this passkey" type="text" autoComplete="off" icon={<LockIcon />} maxLength={LABEL_MAX} value={label} onChange={(value) => { setLabel(value); setMessage(null); }} placeholder="Laptop" help="So you can tell your passkeys apart." />
            </div>
            <div className={`${formStyles.footer} ${formStyles.full}`}>
              {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span />}
              <span className={formStyles.buttons}>
                <button type="button" className={cardStyles.primary} disabled={busy} onClick={() => void add()}>{busy ? "Waiting for your device…" : "Add a passkey"}</button>
              </span>
            </div>
          </>
        ) : (
          <p className={`${cardStyles.hintText} ${formStyles.full}`}>This browser cannot make passkeys.</p>
        )}
      </div>
    </Panel>
  );
}
