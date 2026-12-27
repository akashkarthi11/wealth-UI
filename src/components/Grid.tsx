import type { ReactNode } from "react";

import styles from "./Grid.module.css";

export type GridSplit = "even" | "left" | "right" | "three";

// Cards side by side on a wide screen, one under the other on a phone. `left` and `right` say which side is the wider one.
export default function Grid({ split = "even", children }: { split?: GridSplit; children: ReactNode }) {
  return <div className={styles.grid} data-split={split}>{children}</div>;
}

// One side of a Grid that holds more than one card.
export function Column({ children }: { children: ReactNode }) {
  return <div className={styles.column}>{children}</div>;
}
