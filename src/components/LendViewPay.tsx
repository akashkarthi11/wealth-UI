"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { apiPublicPost } from "@/lib/api";
import { LEND_VIEW_API } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { upiUri } from "@/lib/upi";

import PayApps from "./PayApps";
import PayFallback from "./PayFallback";
import PayQr from "./PayQr";

import styles from "./LendViewPay.module.css";

const decimal = (value: string) => value.replace(/[^\d.]/g, "");
const PENDING_KEY = "lend-pay-pending";
const PENDING_MINUTES = 60;

type Pending = { amount: number; at: number };

function readPending(): Pending | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
    return value && value.amount > 0 && Date.now() - value.at < PENDING_MINUTES * 60_000 ? value : null;
  } catch {
    return null;
  }
}

function writePending(value: Pending | null) {
  try {
    if (value) sessionStorage.setItem(PENDING_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // storage is not available: the question below is then not asked
  }
}

// The pay button on the shared page: the amount starts at what is still owed (change it for a part payment) and the button opens the person's own UPI app with the owner's UPI ID filled in. When they come
// back to this page it asks once whether the payment went through (the page cannot see the result), and one tap sends "I've paid" with that amount; the owner then confirms it. The QR can be saved as an image and picked from the gallery in the UPI app's scanner.
export default function LendViewPay({ upiId, ownerName, owed, token }: { upiId: string; ownerName: string; owed: number; token: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState(owed > 0 ? owed.toFixed(2) : "");
  const [asking, setAsking] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const value = /^\d{1,9}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 ? Number(amount) : null;
  const request = useMemo(() => ({ upiId, name: ownerName, amount: value, note: "Repayment" }), [upiId, ownerName, value]);
  const uri = useMemo(() => upiUri(request), [request]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") setAsking(readPending());
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);

  function started() {
    setSent(false);
    setError("");
    if (value !== null) writePending({ amount: value, at: Date.now() });
  }

  async function confirm() {
    if (!asking || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPublicPost(LEND_VIEW_API.paid, { token, amount: asking.amount, method: "upi", note: "Paid with the payment link" });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    writePending(null);
    setAsking(null);
    setSent(true);
    router.refresh();
  }

  function dismiss() {
    writePending(null);
    setAsking(null);
  }

  return (
    <section className={styles.card} aria-label="Pay now">
      <h2 className={styles.heading}>Pay now</h2>
      {asking ? (
        <div className={styles.ask} role="group" aria-label="Did the payment go through?">
          <p><b>Did your payment of {formatMoney(asking.amount)} go through?</b></p>
          <p className={styles.sub}>If yes, one tap tells the owner. It shows as waiting until they confirm it.</p>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.buttons}>
            <button type="button" className={styles.secondary} onClick={dismiss} disabled={busy}>No</button>
            <button type="button" className={styles.yes} onClick={confirm} disabled={busy}>{busy ? "Sending…" : "Yes, I paid"}</button>
          </div>
        </div>
      ) : null}
      {sent ? <p className={styles.sent} role="status">Sent. It shows as waiting until the owner confirms it.</p> : null}
      <p className={styles.sub}>Pay {ownerName || "the owner"} from your own UPI app. You check and confirm the payment there.</p>
      <label className={styles.label} htmlFor="pay-now-amount">Amount (₹)</label>
      <input id="pay-now-amount" className={styles.input} inputMode="decimal" value={amount} onChange={(event) => setAmount(decimal(event.target.value))} placeholder="Any amount" />
      <a className={styles.pay} href={uri} onClick={started} aria-disabled={value === null && amount !== ""}>{value !== null ? `Pay ${formatMoney(value)} with UPI app` : "Pay with UPI app"}</a>
      <PayApps request={request} onOpen={started} />
      <p className={styles.to}>to <b>{upiId}</b></p>
      <PayFallback upiId={upiId} amount={value} />
      <PayQr uri={uri} fileName="repayment-qr" />
    </section>
  );
}
