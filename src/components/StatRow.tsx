import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./StatRow.module.css";

export interface StatItem {
  // Only needed when two figures may share a label.
  key?: string;
  label: string;
  value: ReactNode;
  // One line under the figure: what it counts or when it is from.
  sub?: ReactNode;
  tone?: "pos" | "neg";
  // Makes the whole card open a screen.
  href?: string;
}

// The headline figures of a screen, side by side: a label, the figure, one line of context.
export default function StatRow({ items }: { items: StatItem[] }) {
  return (
    <div className={styles.row} data-count={Math.min(items.length, 5)}>
      {items.map((item) => {
        const body = (
          <>
            <small>{item.label}</small>
            <b data-tone={item.tone}>{item.value}</b>
            {item.sub ? <span>{item.sub}</span> : null}
          </>
        );
        return item.href
          ? <Link key={item.key ?? item.label} href={item.href} className={styles.stat}>{body}</Link>
          : <div key={item.key ?? item.label} className={styles.stat}>{body}</div>;
      })}
    </div>
  );
}
