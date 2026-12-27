import type { ReactNode } from "react";

import styles from "./Notice.module.css";

// One line the reader should not miss: a caution (amber dot) or something wrong (crimson edge). Never a tinted box.
export default function Notice({ tone = "warn", children }: { tone?: "warn" | "neg" | "info"; children: ReactNode }) {
  return (
    <p className={styles.notice} data-tone={tone} role={tone === "neg" ? "alert" : "note"}>
      <span className={styles.dot} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
