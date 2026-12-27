"use client";

import { useEffect, useMemo, useState } from "react";

import { apiGet, apiPost, fileExists } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { phoneQuietHours, smsSummary } from "@/lib/connectionState";
import { ENDPOINTS, PLAY_APP_AGENT, SMS_APP_FALLBACK_URL } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import { qrModules } from "@/lib/qr";
import type { ReminderResult, SmsConfig, SmsDevice } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import gmail from "./GmailCard.module.css";
import { DownloadIcon, PhoneIcon, UnplugIcon } from "./icons";
import styles from "./SmsCard.module.css";
import StateMessage from "./StateMessage";

const MAX_PHONES = 5;
const LOCAL_ADDRESS = /^https?:\/\/(localhost|127\.0\.0\.1)/i;

// The user's own phones for bank SMS: install the Wealth SMS app, link the phone here (a one-time link and QR, shown once), and disconnect any phone. The app reads only bank SMS and sends them to
// the same reader as Gmail alerts; what it finds is saved or held on the Data quality screen. A phone is named "Phone 1", "Phone 2"... automatically. isAdmin: server details are for admins only.
export default function SmsCard({ isAdmin = false }: { isAdmin?: boolean }) {
  const { data, loading, error, reload } = useApi<SmsDevice[]>(ENDPOINTS.sms.deviceList);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<{ label: string; code: string; address: string; fromEnv: boolean } | null>(null);
  // From the server's environment: the website address the phone connects to and the app download link.
  const [config, setConfig] = useState<SmsConfig | null>(null);
  useEffect(() => {
    let cancelled = false;
    apiGet<SmsConfig>(ENDPOINTS.sms.config).then((result) => {
      if (!cancelled && result.ok) setConfig(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  // The app file is offered only when it is really there (a file on this website is checked; a link set in the environment is trusted).
  const [appUrl, setAppUrl] = useState("");
  useEffect(() => {
    const url = config?.appUrl || SMS_APP_FALLBACK_URL;
    if (!url || !url.startsWith("/")) {
      setAppUrl(url);
      return;
    }
    let cancelled = false;
    fileExists(url).then((found) => {
      if (!cancelled) setAppUrl(found ? url : SMS_APP_FALLBACK_URL);
    });
    return () => {
      cancelled = true;
    };
  }, [config]);
  // Inside the Play Store app the phone links to itself: no install step, and the link opens the app's own Phone SMS screen.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(PLAY_APP_AGENT.test(navigator.userAgent)), []);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [confirming, setConfirming] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const phones = data ?? [];
  const qr = useMemo(() => {
    if (!fresh) return null;
    try {
      return qrModules(fresh.code);
    } catch {
      return null;
    }
  }, [fresh]);

  // Queues one test message to the owner's own profile mobile number, so the phone can be checked before any reminder goes to a person.
  async function testSms() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ReminderResult>(ENDPOINTS.people.reminderSmsTest, {});
    setBusy(false);
    const status = result.data?.outcomes[0]?.status ?? "";
    const text: Record<string, string> = {
      queued: "Test message queued. Your phone sends it to your own number within a few minutes.",
      no_mobile: "Save your mobile number in your profile first.",
      phone_offline: "Your phone has not checked in lately. Open the Wealth SMS app and try again.",
      daily_limit: "20 SMS are already queued today.",
    };
    setMessage(result.ok ? { ok: status === "queued", text: text[status] ?? "Done." } : { ok: false, text: result.error });
  }

  async function link() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setFresh(null);
    const result = await apiPost<SmsDevice>(ENDPOINTS.sms.deviceCreate, { label: `Phone ${1 + Math.max(0, ...phones.map((phone) => Number(/^Phone (\d+)$/.exec(phone.label)?.[1] ?? 0)))}` });
    setBusy(false);
    if (!result.ok || !result.data?.token) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    const address = config?.address ?? window.location.origin;
    setFresh({ label: result.data.label, code: `${address}/sms-link#${result.data.token}`, address, fromEnv: config?.fromEnv ?? false });
    setCopied(false);
    setCopyFailed(false);
    reload();
  }

  async function copy() {
    if (!fresh) return;
    const done = await copyText(fresh.code);
    setCopied(done);
    setCopyFailed(!done);
  }

  async function disconnect(id: string) {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.sms.deviceRevoke, { id });
    setBusy(false);
    setConfirming("");
    setMessage(result.ok ? { ok: true, text: "The phone is disconnected. The app can no longer send SMS." } : { ok: false, text: result.error });
    reload();
  }

  const hint = `${inApp ? "Lets this phone" : "Lets a phone with the Wealth SMS app"} send your bank SMS here. The app reads only SMS from your banks; the text is read into transactions and never stored.`;
  const another = phones.length > 0 && phones.length < MAX_PHONES;
  let body;
  if (loading && !data) {
    body = <StateMessage kind="loading" text="Checking phones…" />;
  } else if (error || !data) {
    body = <StateMessage kind="error" text={error || "Phones could not be loaded."} onRetry={reload} />;
  } else {
    body = (
      <>
        {phones.length === 0 && !fresh ? <p className={gmail.note}>{inApp ? "Not connected. Choose Connect to link this phone." : "Not connected. Install the app on your Android phone, then choose Connect."}</p> : null}
        {phones.length > 0 ? (
          <ul className={styles.list}>
            {phones.map((phone) => {
              const quiet = phoneQuietHours(phone);
              const auto = phone.status?.autoSending;
              return (
                <li key={phone.id} className={styles.device}>
                  <div className={gmail.row}>
                    <div className={gmail.who}>
                      <b>{phone.label}</b>
                      <small>
                        {phone.lastSeenAt ? `Last SMS received ${formatStamp(phone.lastSeenAt)} · ${phone.lastRead} read, ${phone.lastSaved} saved` : "Linked. Waiting for the first SMS."}
                      </small>
                      {phone.status ? (
                        <small>
                          {auto === "on" ? "Automatic sending on" : auto === "limited" ? "Automatic sending may stop: the phone limits the app" : "Automatic sending off: SMS access not allowed"}
                          {phone.status.syncMinutes ? ` · catch-up every ${phone.status.syncMinutes >= 60 ? `${phone.status.syncMinutes / 60} h` : `${phone.status.syncMinutes} min`}` : " · catch-up off"}
                          {phone.status.appVersion ? ` · app ${phone.status.appVersion}` : ""}
                          {phone.status.lastSeen ? ` · ${phone.status.lastSeen}` : ""}
                          {phone.status.reportedAt ? ` · reported ${formatStamp(phone.status.reportedAt)}` : ""}
                        </small>
                      ) : null}
                      {phone.status?.canSend != null ? (
                        <small>
                          {phone.status.canSend ? "Can send SMS reminders" : "SMS sending not allowed: allow it in the app to send reminders"}
                          {phone.status.canSend ? ` · ${phone.sentToday ?? 0} sent today` : ""}
                          {phone.lastSentAt ? ` · last sent ${formatStamp(phone.lastSentAt)}` : ""}
                        </small>
                      ) : null}
                    </div>
                    <div className={gmail.end}>
                      {quiet !== null ? (
                        <span className={`${gmail.badge} ${gmail.down}`} title="The phone has not reported within twice its catch-up interval: open the app, or check the phone's network and battery settings">
                          Quiet for {quiet} h
                        </span>
                      ) : (
                        <span className={`${gmail.badge} ${auto === "on" || (!phone.status && phone.lastSeenAt) ? gmail.up : ""}`}>{phone.status ? (auto === "on" ? "Working" : auto === "limited" ? "Needs attention" : "Switched off") : phone.lastSeenAt ? "Working" : "Not used yet"}</span>
                      )}
                      {confirming === phone.id ? null : (
                        <div className={gmail.actions}>
                          {phone.status?.canSend ? <button type="button" className={cardStyles.secondary} onClick={testSms} disabled={busy}>Send test SMS</button> : null}
                          <button type="button" className={gmail.danger} onClick={() => setConfirming(phone.id)} disabled={busy}><UnplugIcon /> Disconnect</button>
                        </div>
                      )}
                    </div>
                  </div>
                  {confirming === phone.id ? (
                    <div className={gmail.confirm} role="alertdialog" aria-label={`Disconnect ${phone.label}`}>
                      <p>Disconnect {phone.label}? The app stops sending SMS and its code stops working at once. SMS already read stay in your transactions.</p>
                      <div className={gmail.actions}>
                        <button type="button" className={cardStyles.secondary} onClick={() => setConfirming("")} disabled={busy}>Keep connected</button>
                        <button type="button" className={gmail.danger} onClick={() => disconnect(phone.id)} disabled={busy}><UnplugIcon /> {busy ? "Disconnecting…" : "Yes, disconnect"}</button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {fresh ? (
          <div className={styles.codeBox} role="status">
            <b>{fresh.label} is linked. Finish in the app.</b>
            <p>{inApp ? "Tap Open the link below to finish on this phone." : "Open this link on your phone and tap Open in the Wealth SMS app, or scan the code below from another screen. Or copy the link and paste it into the app."} It is shown only now; if you lose it, disconnect this phone and link it again.</p>
            {qr ? (
              <svg className={styles.qr} viewBox={`-2 -2 ${qr.length + 4} ${qr.length + 4}`} role="img" aria-label="QR code with the link" shapeRendering="crispEdges">
                <rect className={styles.qrLight} x="-2" y="-2" width={qr.length + 4} height={qr.length + 4} />
                <path className={styles.qrDark} d={qr.map((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("")} />
              </svg>
            ) : null}
            <code className={styles.code}>{fresh.code}</code>
            {copyFailed ? <p className={cardStyles.error} role="status">Could not copy automatically. Press and hold the link above, choose Select all, then Copy.</p> : null}
            <div className={gmail.actions}>
              <button type="button" className={cardStyles.primary} onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
              <a className={styles.install} href={fresh.code} target="_blank" rel="noreferrer">Open the link</a>
              <button type="button" className={cardStyles.secondary} onClick={() => setFresh(null)}>Done</button>
            </div>
            {LOCAL_ADDRESS.test(fresh.address) ? (
              <p>{isAdmin ? "A phone cannot reach localhost. Set WEALTH_PUBLIC_URL on the Wealth server to an address the phone can reach (or open Wealth by this PC's IP address), then disconnect this phone and link it again." : "This link will not open on a phone yet. Ask the owner to fix it, then disconnect this phone and link it again."}</p>
            ) : null}
            {isAdmin ? <p>The phone connects to {fresh.address}{fresh.fromEnv ? "." : " (the address you opened Wealth with; the server has no WEALTH_PUBLIC_URL set)."}</p> : null}
          </div>
        ) : null}

        {another || !inApp ? (
          <div className={gmail.actions}>
            {another ? <button type="button" className={cardStyles.secondary} onClick={() => void link()} disabled={busy}><PhoneIcon /> {busy ? "Linking…" : "Connect another phone"}</button> : null}
            {inApp ? null : appUrl ? <a className={styles.install} href={appUrl} download><DownloadIcon /> Install the app</a> : <span className={styles.soon}>App coming soon</span>}
          </div>
        ) : null}

        {phones.length > 0 ? null : inApp ? (
          <ol className={styles.steps}>
            <li><b>Connect</b> this phone here, then tap <b>Open the link</b>.</li>
            <li>On the <b>Phone SMS</b> screen choose <b>I agree</b>, then allow SMS access. Bank SMS then arrive as transactions.</li>
          </ol>
        ) : (
          <ol className={styles.steps}>
            <li><b>Install</b> the Wealth SMS app on your Android phone{appUrl ? " (the Install button above)" : " (the app is coming soon)"}.</li>
            <li><b>Connect</b> a phone here, then open the link it gives on your phone (or copy it).</li>
            <li>Tap <b>Open in the Wealth SMS app</b> (or paste the link in the app) and allow SMS access. Bank SMS then arrive as transactions.</li>
          </ol>
        )}
        <p className={styles.note}>What is read and kept: only SMS from the bank names you choose in the app; the text is turned into a transaction and never stored. <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.</p>
      </>
    );
  }

  const summary = data ? smsSummary(phones) : null;
  const action = summary?.state === "none" ? { label: busy ? "Linking…" : "Connect", onClick: () => void link() } : undefined;
  return (
    <ConnectionPanel title="SMS (phone app)" hint={hint} state={summary?.state} syncedAt={summary?.syncedAt} action={action} keepOpen={fresh !== null} lazy message={message}>
      <div className={gmail.card}>
        {body}
        {message ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
      </div>
    </ConnectionPanel>
  );
}
