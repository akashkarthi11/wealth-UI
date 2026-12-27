import Link from "next/link";

import { ACCOUNT_ROUTES, ROUTES } from "@/lib/constants";

import styles from "./SmsLinkPage.module.css";

// Where a user lands after deleting their own account. Open without sign-in: the account is gone by then.
export default function AccountDeletedPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1>Your account is deleted</h1>
        <p>Your Wealth account and everything you recorded in it are deleted. No copy is kept.</p>
        <p>You are signed out on every device. If a phone was linked for bank SMS, that link has stopped, and you can remove the Wealth app from the phone.</p>
        <Link className={styles.secondary} href={ROUTES.login}>Go to the sign-in page</Link>
        <p><Link className={styles.link} href={ACCOUNT_ROUTES.privacy}>Privacy policy</Link></p>
      </div>
    </main>
  );
}
