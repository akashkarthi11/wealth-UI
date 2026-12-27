"use client";

import styles from "./ConnectionCard.module.css";

// The panel inside an opened connection row: what it is and a Test button. The row's state is read again by the test, so the state above is the answer.
export default function TestPanel({ detail, status, enabled, checking, result, onTest }: { detail: string; status: string; enabled: boolean; checking: boolean; result: string | null; onTest: () => void }) {
  return (
    <div className={styles.body}>
      <p className={styles.hintText}>{detail}</p>
      <div className={styles.actions}>
        {result ? <span className={styles.ok} role="status">{result}</span> : <span className={styles.hintText}>{status === "UP" ? "It answers now." : status === "OFF" ? "Switched off: not tested." : "It does not answer now."}</span>}
        <span className={styles.buttons}>
          <button type="button" className={styles.primary} onClick={onTest} disabled={checking || !enabled}>{checking ? "Testing…" : "Test connection"}</button>
        </span>
      </div>
    </div>
  );
}
