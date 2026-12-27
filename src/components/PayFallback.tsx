"use client";

import { useState } from "react";

import { copyText } from "@/lib/clipboard";
import { formatMoney } from "@/lib/format";

import styles from "./PayFallback.module.css";

// Shown under a "Pay with UPI app" button. Most UPI apps refuse a link to a personal UPI ID opened from a browser ("Something went wrong"), so the payer can copy the ID and pay inside the app by hand.
export default function PayFallback({ upiId, amount }: { upiId: string; amount: number | null }) {
  const [copied, setCopied] = useState<"done" | "failed" | "">("");

  async function copy() {
    setCopied((await copyText(upiId)) ? "done" : "failed");
  }

  return (
    <div className={styles.box}>
      <p className={styles.lead}>If the app shows an error, pay by hand: open your UPI app, choose <b>Pay to UPI ID</b>, paste the ID{amount !== null ? ` and enter ${formatMoney(amount)}` : ""}.</p>
      <div className={styles.row}>
        <code className={styles.id}>{upiId}</code>
        <button type="button" className={styles.copy} onClick={copy}>{copied === "done" ? "Copied" : "Copy UPI ID"}</button>
      </div>
      {copied === "failed" ? <p className={styles.hint}>Could not copy automatically. Press and hold the ID, choose Select all, then Copy.</p> : null}
    </div>
  );
}
