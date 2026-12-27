import { formatMoney } from "@/lib/format";
import { UPI_ID, upiUri } from "@/lib/upi";

import PayApps from "./PayApps";
import PayFallback from "./PayFallback";
import PayQr from "./PayQr";

import styles from "./PayPage.module.css";

// What the /pay address says, checked: a valid UPI ID, and an amount only when it is a positive number up to 2 decimals.
export default function PayPage({ upiId, name, amount, note }: { upiId: string; name: string; amount: string; note: string }) {
  if (!UPI_ID.test(upiId) || upiId.length > 60) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <h1>Payment link</h1>
          <p className={styles.error}>This payment link is not complete. Ask the person who sent it to send it again.</p>
        </section>
      </main>
    );
  }
  const value = /^\d{1,9}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 ? Number(amount) : null;
  const request = { upiId, name, amount: value, note };
  const href = upiUri(request);
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <p className={styles.warn} role="note">Unverified link — check the name and UPI ID before paying.</p>
        <p className={styles.kicker}>Pay{name ? ` ${name}` : ""}</p>
        {value !== null ? <p className={styles.amount}>{formatMoney(value)}</p> : <p className={styles.amountHint}>Enter the amount in your UPI app</p>}
        <p className={styles.to}>to <b>{upiId}</b></p>
        {note ? <p className={styles.note}>{note}</p> : null}
        <a className={styles.pay} href={href}>Pay with UPI app</a>
        <PayApps request={request} />
        <PayFallback upiId={upiId} amount={value} />
        <PayQr uri={href} fileName="pay-qr" />
        <p className={styles.help}>Opens GPay, PhonePe, Paytm or your bank app with these details. You check and confirm the payment there.</p>
      </section>
    </main>
  );
}
