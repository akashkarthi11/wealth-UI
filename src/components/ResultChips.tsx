import styles from "./ResultChips.module.css";

export interface ChipItem {
  label: string;
  value: number;
  tone?: "good" | "bad";
}

// The counts of one read as small chips. The sentence is for screen readers, which skip the chips.
export default function ResultChips({ items, summary }: { items: ChipItem[]; summary: string }) {
  return (
    <div className={styles.chips} role="status">
      <span className={styles.srOnly}>{summary}</span>
      {items.map((item) => (
        <span key={item.label} className={styles.chip} aria-hidden="true">
          <b className={item.tone ? styles[item.tone] : undefined}>{item.value}</b>
          {item.label}
        </span>
      ))}
    </div>
  );
}
