import type { ReactNode } from "react";

import styles from "./BarRows.module.css";
import Meter from "./Meter";

export interface BarRow {
  key: string;
  title: ReactNode;
  // The figure at the right and a short word after it (its share).
  value: ReactNode;
  valueNote?: string;
  // How full the bar is, 0 to 100; null leaves the bar out.
  bar: number | null;
  // What the bar says, for a screen reader.
  barLabel: string;
  tone?: "neg";
  // A mark on the same scale (the usual amount), 0 to 100.
  tick?: number | null;
  sub?: ReactNode;
}

// Amounts compared on one scale: a name with its figure, a bar, then a line of context.
export default function BarRows({ rows, label }: { rows: BarRow[]; label: string }) {
  return (
    <ul className={styles.rows} aria-label={label}>
      {rows.map((row) => (
        <li key={row.key} className={styles.row}>
          <div className={styles.head}>
            <b>{row.title}</b>
            <span className={styles.amount}>
              {row.value}
              {row.valueNote ? <small> · {row.valueNote}</small> : null}
            </span>
          </div>
          {row.bar !== null ? (
            <div className={styles.track}>
              <Meter value={row.bar} label={row.barLabel} tone={row.tone} />
              {row.tick != null ? <span className={styles.tick} style={{ left: `${row.tick}%` }} aria-hidden="true" /> : null}
            </div>
          ) : null}
          {row.sub ? <small className={styles.sub}>{row.sub}</small> : null}
        </li>
      ))}
    </ul>
  );
}
