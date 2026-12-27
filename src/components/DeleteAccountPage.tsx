import Link from "next/link";

import { ACCOUNT_ROUTES, PRIVACY_CONTACT } from "@/lib/constants";

import styles from "./SmsLinkPage.module.css";

const MAIL_SUBJECT = "Delete my Wealth account";

// How to delete a Wealth account, open without sign-in. Google Play links here, so the page stands on its own.
export default function DeleteAccountPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1>Delete your Wealth account</h1>
        <p>This page is for users of Wealth, the app and this website. You can delete your account and all its data yourself, at any time.</p>

        <span className={styles.step}>If you can sign in</span>
        <p>Sign in, open My profile and choose Delete my account. You confirm with your email and password, and the account is deleted at once.</p>
        <Link className={styles.primary} href={ACCOUNT_ROUTES.profile}>Sign in and delete</Link>

        <span className={styles.step}>If you cannot sign in</span>
        {PRIVACY_CONTACT ? (
          <>
            <p>Write to <b>{PRIVACY_CONTACT}</b> from the email address of your account and ask for it to be deleted. It is done within 7 days, and you get a reply when it is done.</p>
            <a className={styles.secondary} href={`mailto:${PRIVACY_CONTACT}?subject=${encodeURIComponent(MAIL_SUBJECT)}`}>Write the email</a>
          </>
        ) : (
          <p>Ask the administrator of the Wealth you signed up to, from the email address of your account, to delete it. It is done within 7 days, and you get a reply when it is done.</p>
        )}

        <h2>What is deleted</h2>
        <p>Your accounts, balances, transactions, investments, people, tax details and AI chats, and your sign-in: email, password and passkeys. Your Gmail, broker and phone SMS connections are ended and their keys deleted.</p>

        <h2>What is kept</h2>
        <p>One line: the date, the role the account had and the number of records removed. It holds no name, no email and nothing you recorded. No copy of your data is kept. Safety copies of the database made before the deletion are removed within 30 days.</p>
        <p><Link className={styles.link} href={ACCOUNT_ROUTES.privacy}>Privacy policy</Link></p>
      </div>
    </main>
  );
}
