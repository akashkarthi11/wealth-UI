"use client";

import { usePrivacy } from "./PrivacyProvider";
import styles from "./PrivacyToggle.module.css";

// Eye button: the label names the action; a "Hidden" pill shows while balances are masked.
export default function PrivacyToggle() {
  const { masked, toggle } = usePrivacy();
  const label = masked ? "Show balances" : "Hide balances";
  return (
    <button type="button" className={styles.toggle} data-masked={masked} onClick={toggle} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        {masked ? <path d="M3 3l18 18" /> : null}
      </svg>
      {masked ? <span className={styles.pill} aria-hidden="true">Hidden</span> : null}
    </button>
  );
}
