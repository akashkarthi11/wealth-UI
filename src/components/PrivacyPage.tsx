import Link from "next/link";

import { ACCOUNT_ROUTES, PRIVACY_CONTACT } from "@/lib/constants";

import styles from "./SmsLinkPage.module.css";

const UPDATED = "27 December 2026";

// Plain-words privacy policy for Wealth and the Wealth SMS app. Kept short on purpose: every sentence is something the code actually does.
export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1>Privacy policy</h1>
        <p>Wealth is a personal finance tool. It is run by its owner for their own household, and this page explains what it reads, keeps and shares. Last updated {UPDATED}.</p>

        <h2>What Wealth keeps</h2>
        <p>Your sign-in details, the bank accounts and people you add, and the transactions read from your bank alerts, statements and SMS. Everything belongs to the signed-in user and is shown only to that user.</p>

        <h2>The Wealth SMS app (Android)</h2>
        <p>The app reads SMS on your phone only after you connect it to your own Wealth and allow SMS access. It looks at the sender name of each SMS and reads only those from the bank names you chose in the app. Every other SMS is ignored and never leaves the phone.</p>
        <p>To find a bank you have not listed, the app checks on the phone whether an SMS from an unknown bank-style sender reads like a bank alert (an amount with debited, credited or an account). If so it keeps only that sender id and the bank name written in the text, and offers it to you on the screen. The text of such an SMS is not stored and not sent anywhere.</p>
        <p>A timed catch-up (every few minutes to once a day, or off, as you choose) reads the phone's inbox for bank SMS the app was not woken for and sends those. With every call the app also tells your Wealth its version, whether automatic sending is on, the catch-up interval and the sender id of the last SMS it saw, so your Wealth can show the phone's state. No SMS text is part of that. Once a day the app also reads the public release notes of its own GitHub repository to learn whether a newer build exists; that request carries nothing about you or the phone.</p>
        <p>A bank SMS is sent to your Wealth, which turns it into a transaction. The SMS text itself is not stored by the app or by Wealth; only the transaction (date, amount, description, bank) is kept. Messages that could not be sent yet wait on the phone and are deleted once sent or when you disconnect.</p>
        <p>Optional and off by default: SMS reminders. Only if you allow Send SMS, the app can send the SMS reminder you queue yourself in Wealth (Remind a person who owes you) to the mobile number you saved for that person, from your own SIM, at most 5 at a time and 20 a day. Wealth tells the app the number and one fixed message; the app keeps only a masked number and the result of the last five, and tells Wealth whether each one went. Normal SMS charges of your plan may apply. Nothing is sent unless you queue it.</p>
        <p>Optional and off by default: the Payment app samples card. If you allow Notification access and switch it on, the app keeps the last 30 notifications of PhonePe, Google Pay and Paytm on the phone only, so their wording can be checked. Nothing is sent to Wealth or anyone else; you copy it yourself if you choose to share it, and you can turn it off and clear it at any time.</p>
        <p>The app holds one secret code for your phone. Wealth keeps only a hash of it. Disconnecting in Wealth or in the app ends access at once.</p>

        <h2>Permissions the app asks for</h2>
        <p><b>Receive SMS</b>: to see a bank SMS when it arrives. <b>Read SMS</b>: for "Send the last 30 days" and for the timed catch-up, to read bank SMS already in the inbox. <b>Internet</b>: to send to your Wealth. <b>Send SMS</b>: only for the optional SMS reminders you queue in Wealth. <b>Notification access</b>: only for the optional Payment app samples card, to read PhonePe, Google Pay and Paytm notifications. <b>Notifications</b>: a short line when bank SMS were sent or a new bank sender was found; you can turn it off in the app. <b>Run in the background</b> (a foreground service with a small ongoing notification): only when you set the catch-up under 15 minutes. <b>Start after restart</b>: to put the catch-up timer back. <b>Ignore battery optimisation</b>: asked only if you tap "Allow running in the background". The app has no advertising, analytics or third-party code.</p>

        <h2>Sharing</h2>
        <p>Nothing is sold or shared with anyone. Data goes only between your phone, your Wealth server and the services Wealth itself uses to run (its database and, when you connect them, your own Gmail or broker accounts).</p>

        <h2>Your choices</h2>
        <p>You can disconnect a phone or remove a connection at any time. You can also delete your account and everything in it yourself: open My profile and choose Delete my account. If you cannot sign in, see <Link className={styles.link} href={ACCOUNT_ROUTES.deleteAccount}>Delete your Wealth account</Link>.</p>

        <h2>After you delete your account</h2>
        <p>Everything you recorded, your sign-in details and your connections are deleted at once, and no copy is kept. One line stays: the date, the role the account had and the number of records removed, with no name, no email and nothing you recorded. Safety copies of the database made before the deletion are removed within 30 days.</p>

        <h2>Contact</h2>
        <p>Questions about this policy, or a request to delete an account you cannot sign in to, go to {PRIVACY_CONTACT ? <b>{PRIVACY_CONTACT}</b> : "the administrator of the Wealth you signed up to"}.</p>
      </div>
    </main>
  );
}
