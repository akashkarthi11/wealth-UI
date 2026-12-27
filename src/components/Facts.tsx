import type { ReactNode } from "react";

import styles from "./Facts.module.css";

export interface Fact {
  label: string;
  value: ReactNode;
  // A smaller line under the figure.
  sub?: ReactNode;
  tone?: "pos" | "neg";
}

// A few figures inside a card, side by side: a small label over each. Two to four of them. `wrap` lets a long value run onto a second line instead of being cut.
export default function Facts({ items, wrap = false }: { items: Fact[]; wrap?: boolean }) {
  return (
    <dl className={styles.facts} data-count={Math.min(items.length, 4)} data-wrap={wrap ? "true" : undefined}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd data-tone={item.tone}>{item.value}</dd>
          {item.sub ? <dd className={styles.sub}>{item.sub}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

// The same facts as lines: the name at the left, its value at the right, a rule between them. `columns` sets a long list in two columns on a wide card.
export function Details({ items, columns = false }: { items: Fact[]; columns?: boolean }) {
  return (
    <dl className={styles.details} data-columns={columns ? "true" : undefined}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd data-tone={item.tone}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
