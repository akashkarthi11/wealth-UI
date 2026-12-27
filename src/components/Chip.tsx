import type { ReactNode } from "react";

import kit from "./Kit.module.css";

export type ChipTone = "pos" | "neg" | "warn" | "line";

const TONE: Record<ChipTone, string> = { pos: kit.chipPos, neg: kit.chipNeg, warn: kit.chipWarn, line: kit.chipLine };

// A short state word: Verified, Paused, 2 days late. `dot` puts a small mark before it.
export default function Chip({ tone, dot, children }: { tone?: ChipTone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={tone ? TONE[tone] : kit.chip}>
      {dot ? <span className={kit.chipDot} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
