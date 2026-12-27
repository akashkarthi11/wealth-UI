import { compact } from "./DashboardShared";
import styles from "./ColumnChart.module.css";

export interface ColumnItem {
  // Under the bar: a month, a day.
  label: string;
  value: number;
  // Said on hover and to a screen reader; the short figure over the bar is used when it is not given.
  title?: string;
}

// One figure per month or day as upright bars, the latest one in the brand colour. A handful to a dozen bars.
export default function ColumnChart({ items, label, format = compact }: { items: ColumnItem[]; label: string; format?: (value: number) => string }) {
  const top = Math.max(...items.map((item) => item.value), 0);
  return (
    <ol className={styles.chart} aria-label={label}>
      {items.map((item, index) => (
        <li key={item.label} data-now={index === items.length - 1 ? "true" : undefined} title={item.title ?? `${item.label}: ${format(item.value)}`}>
          <b>{item.value > 0 ? format(item.value) : ""}</b>
          <span className={styles.track}><i style={{ height: `${top > 0 ? Math.max((item.value / top) * 100, item.value > 0 ? 4 : 0) : 0}%` }} /></span>
          <small>{item.label}</small>
        </li>
      ))}
    </ol>
  );
}
