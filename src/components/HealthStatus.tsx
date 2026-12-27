import type { Health } from "@/lib/connectionHealth";

import styles from "./ConnectionHealth.module.css";

const STATUS: Record<Health, { icon: string; text: string; tone: string }> = {
  healthy: { icon: "✓", text: "Working", tone: styles.up },
  untested: { icon: "?", text: "Not tested", tone: "" },
  degraded: { icon: "!", text: "Needs attention", tone: styles.warn },
  failing: { icon: "✕", text: "Needs attention", tone: styles.down },
  off: { icon: "○", text: "Switched off", tone: "" },
};

// A service's state as an icon and words, so it never relies on colour alone.
export default function HealthStatus({ health }: { health: Health }) {
  const item = STATUS[health];
  return (
    <span className={`${styles.badge} ${styles.status} ${item.tone}`}>
      <span aria-hidden="true">{item.icon}</span>
      {item.text}
    </span>
  );
}
