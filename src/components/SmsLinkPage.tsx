"use client";

import { useEffect, useState } from "react";

import { fileExists } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { SMS_APP_FALLBACK_URL, SMS_APP_FILE } from "@/lib/constants";

import styles from "./SmsLinkPage.module.css";

const APP_PACKAGE = "com.wealth.sms";
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{32,64}$/;

// Opened on the phone from the link made in Connections > SMS. The phone's secret is in the part of the address after # (the browser never sends that to any server); this page
// only passes it on to the Wealth SMS app, on this phone. Nothing is saved or sent from here.
export default function SmsLinkPage() {
  const [token, setToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  // The app file on this website when it is there, else the published release (the same choice the SMS card on Connections makes).
  const [appUrl, setAppUrl] = useState(SMS_APP_FALLBACK_URL);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    const value = window.location.hash.replace(/^#/, "");
    setToken(TOKEN_SHAPE.test(value) ? value : "");
    setOrigin(window.location.origin);
    fileExists(SMS_APP_FILE).then((found) => setAppUrl(found ? SMS_APP_FILE : SMS_APP_FALLBACK_URL));
  }, []);

  if (token === null) return <main className={styles.page}><div className={styles.card}><p role="status">Loading…</p></div></main>;

  const code = `${origin}|${token}`;
  // The Wealth SMS app opens on this link (Android). If it is not installed Android goes to the fallback address.
  const query = `address=${encodeURIComponent(origin)}&token=${encodeURIComponent(token)}`;
  const openApp = `intent://connect?${query}#Intent;scheme=wealthsms;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(`${origin}/sms-link`)};end`;

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1>Connect Wealth SMS</h1>
        {!token ? (
          <p className={styles.error}>This link is incomplete. In Wealth open Connections &gt; SMS, tap Connect a phone and open the new link on your phone.</p>
        ) : (
          <>
            <span className={styles.step}>Step 1</span>
            <a className={styles.secondary} href={appUrl} download>Install the Wealth SMS app</a>
            <span className={styles.step}>Step 2</span>
            <a className={styles.primary} href={openApp}>Open in the Wealth SMS app</a>
            <p>The app links this phone to your Wealth and asks to allow SMS. If nothing opens, copy the code and paste it into the app.</p>
            <button type="button" className={styles.secondary} aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>{showCode ? "Hide code" : "Show code"}</button>
            {showCode ? <code className={styles.code}>{code}</code> : null}
            <button type="button" className={styles.secondary} onClick={async () => setCopied(await copyText(code))}>{copied ? "Copied" : "Copy the code"}</button>
            {copied === false ?<p className={styles.error}>Could not copy automatically. Press and hold the code, choose Select all, then Copy.</p> : null}
          </>
        )}
      </div>
    </main>
  );
}
