import type { ReactNode } from "react";

import styles from "./Meter.module.css";

type Tone = "neg" | "quiet";

const RADIUS = 15.5;
const ROUND = 2 * Math.PI * RADIUS;
const share = (value: number): number => Math.max(0, Math.min(100, value));

// How much of something is used or done, as a bar. `label` says it in words for a screen reader.
export default function Meter({ value, label, tone, thin = false }: { value: number; label: string; tone?: Tone; thin?: boolean }) {
  return (
    <div className={styles.meter} data-thin={thin ? "true" : undefined} role="img" aria-label={label}>
      <i data-tone={tone} style={{ width: `${share(value)}%` }} />
    </div>
  );
}

// The same as a ring with a short text in the middle (a score, a percent).
export function Ring({ value, label, children, size = 64, tone }: { value: number; label: string; children?: ReactNode; size?: number; tone?: Tone }) {
  return (
    <span className={styles.ring} role="img" aria-label={label} style={{ width: size, height: size, fontSize: Math.round(size * 0.24) }}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className={styles.track} cx="18" cy="18" r={RADIUS} />
        <circle className={styles.arc} data-tone={tone} cx="18" cy="18" r={RADIUS} strokeDasharray={`${((share(value) / 100) * ROUND).toFixed(2)} ${ROUND.toFixed(2)}`} transform="rotate(-90 18 18)" />
      </svg>
      {children !== undefined ? <span>{children}</span> : null}
    </span>
  );
}
