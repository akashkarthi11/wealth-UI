"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, GMAIL_CALLBACK_PATH } from "@/lib/constants";
import { gmailSummary } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";
import type { GmailConnectUrl, GmailStatus } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import GmailAutoFetch from "./GmailAutoFetch";
import styles from "./GmailCard.module.css";
import { MailIcon, PulseIcon, UnplugIcon } from "./icons";
import StateMessage from "./StateMessage";
import StatementPasswords from "./StatementPasswords";

// The signed-in user's own Gmail: up to five mailboxes, each with its status, Test and Disconnect; connect another through Google's consent page (read-only); and the credentials statements are
// opened with (shared by all the mailboxes). What is read from Gmail (alerts, statements) is on the Data quality screen and covers every mailbox.
export default function GmailCard() {
  const { data, loading, error, reload } = useApi<GmailStatus>(ENDPOINTS.gmail.status);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // slot: which mailbox to connect (the first one when none is connected yet; otherwise the first free number, or the one to reconnect).
  async function connect(slot: number) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailConnectUrl>(ENDPOINTS.gmail.connectUrl, { redirectUri: `${window.location.origin}${GMAIL_CALLBACK_PATH}`, slot });
    if (result.ok && result.data?.url) {
      window.location.assign(result.data.url);
      return;
    }
    setBusy(false);
    setMessage({ ok: false, text: result.error });
  }

  async function test(slot: number) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailStatus>(ENDPOINTS.gmail.testMailbox, { slot });
    setBusy(false);
    const worked = result.data?.mailboxes?.find((box) => box.slot === slot)?.status === "ok";
    setMessage(result.ok ? (worked ? { ok: true, text: `Mailbox ${slot} answered. The connection works.` } : { ok: false, text: `Google did not accept the saved sign-in for mailbox ${slot}. Reconnect it.` }) : { ok: false, text: result.error });
    reload();
  }

  async function disconnect(slot: number) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<GmailStatus>(ENDPOINTS.gmail.disconnectMailbox, { slot });
    setBusy(false);
    setConfirming(null);
    setMessage(result.ok ? { ok: true, text: `Mailbox ${slot} is disconnected.` } : { ok: false, text: result.error });
    reload();
  }

  const hint = "Lets the app read your bank alert emails and statements, from up to five Gmail mailboxes. Read-only: it can never send, delete or change mail.";
  let body;
  if (loading && !data) {
    body = <StateMessage kind="loading" text="Checking Gmail…" />;
  } else if (error || !data) {
    body = <StateMessage kind="error" text={error || "Gmail could not be loaded."} onRetry={reload} />;
  } else if (!data.appConfigured && !data.connected) {
    body = <p className={styles.note}>Gmail is not available yet. Ask the owner to switch this on.</p>;
  } else if (!data.connected) {
    body = <p className={styles.note}>Not connected. Choose Connect: you sign in on Google and allow read-only access to your mail.</p>;
  } else {
    const max = data.maxMailboxes || 5;
    // An older server answers without the list: its one mailbox is shown as the first.
    const mailboxes = data.mailboxes?.length ? data.mailboxes : [{ slot: 1, email: data.email, status: data.status, checkedAt: data.checkedAt }];
    const used = new Set(mailboxes.map((box) => box.slot));
    const freeSlot = Array.from({ length: max }, (_, index) => index + 1).find((slot) => !used.has(slot));
    body = (
      <>
        <div className={styles.status}>
          {mailboxes.map((box) => {
            const failed = box.status === "failed";
            return (
              <div key={box.slot} className={styles.mailbox}>
                <div className={styles.row}>
                  <div className={styles.who}>
                    <b>Mailbox {box.slot}: {box.email || "your Gmail"}</b>
                    <small>{box.checkedAt ? `Last checked ${formatStamp(box.checkedAt)}` : "Not checked yet"}</small>
                  </div>
                  <div className={styles.end}>
                    <span className={`${styles.badge} ${failed ? styles.down : box.status === "ok" ? styles.up : ""}`}>{failed ? "Needs attention" : box.status === "ok" ? "Working" : "Not tested"}</span>
                    {confirming === box.slot ? null : (
                      <div className={styles.actions}>
                        {failed ? <button type="button" className={cardStyles.primary} onClick={() => connect(box.slot)} disabled={busy}><MailIcon /> Reconnect</button> : null}
                        <button type="button" className={cardStyles.secondary} onClick={() => test(box.slot)} disabled={busy}><PulseIcon /> {busy ? "Working…" : "Test"}</button>
                        <button type="button" className={styles.danger} onClick={() => setConfirming(box.slot)} disabled={busy}><UnplugIcon /> Disconnect</button>
                      </div>
                    )}
                  </div>
                </div>
                {confirming === box.slot ? (
                  <div className={styles.confirm} role="alertdialog" aria-label={`Disconnect mailbox ${box.slot}`}>
                    <p>Disconnect mailbox {box.slot}? The app stops reading its mail. Your saved credentials are kept, so you can connect again any time without typing them.</p>
                    <div className={styles.actions}>
                      <button type="button" className={cardStyles.secondary} onClick={() => setConfirming(null)} disabled={busy}>Keep connected</button>
                      <button type="button" className={styles.danger} onClick={() => disconnect(box.slot)} disabled={busy}><UnplugIcon /> {busy ? "Disconnecting…" : "Yes, disconnect"}</button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
          {freeSlot ? (
            <div className={styles.actions}>
              <button type="button" className={cardStyles.secondary} onClick={() => connect(freeSlot)} disabled={busy}><MailIcon /> {busy ? "Opening Google…" : "Connect another Gmail"}</button>
              <small className={styles.note}>{mailboxes.length} of {max} mailboxes connected.</small>
            </div>
          ) : <small className={styles.note}>All {max} mailboxes are connected.</small>}
        </div>
        <StatementPasswords
          passwordsSet={data.statementPasswordsSet}
          panSaved={data.panSaved}
          dobSaved={data.dobSaved}
          nameSaved={data.nameSaved ?? false}
          extraLabels={data.extraLabels ?? []}
          onChanged={reload}
        />
        <GmailAutoFetch status={data} onChanged={reload} />
      </>
    );
  }

  const summary = data ? gmailSummary(data) : null;
  const firstFailed = data?.mailboxes?.find((box) => box.status === "failed")?.slot ?? 1;
  const action = !data ? undefined : !data.connected ? (data.appConfigured ? { label: busy ? "Opening Google…" : "Connect", onClick: () => void connect(1) } : null) : summary?.state === "attention" ? { label: "Reconnect", onClick: () => void connect(firstFailed) } : undefined;
  return (
    <ConnectionPanel title="Gmail" hint={hint} state={summary?.state} syncedAt={summary?.syncedAt} action={action} keepOpen={confirming !== null} lazy message={message}>
      <div className={styles.card}>
        {body}
        {message ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
      </div>
    </ConnectionPanel>
  );
}
