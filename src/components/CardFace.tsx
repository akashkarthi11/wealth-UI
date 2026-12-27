import type { ReactNode } from "react";

import { hueOf } from "./Mono";
import styles from "./CardFace.module.css";

// A credit card drawn as a card: its name, the last digits, what is owed and the next date. The colour comes from the card's name.
export default function CardFace({ name, kind = "Credit card", digits, owedLabel = "Owed now", owed, dateLabel, date }: {
  name: string;
  kind?: string;
  digits?: string | null;
  owedLabel?: string;
  owed: ReactNode;
  dateLabel?: string;
  date?: string;
}) {
  return (
    <div className={styles.face} style={{ ["--h" as string]: hueOf(name) }}>
      <div className={styles.top}>
        <span><b>{name}</b><small>{kind}</small></span>
        <span className={styles.rings} aria-hidden="true"><i /><i /></span>
      </div>
      <i className={styles.chip} aria-hidden="true" />
      <p className={styles.number}>•••• •••• •••• {digits || "••••"}</p>
      <div className={styles.bottom}>
        <span><small>{owedLabel}</small><b>{owed}</b></span>
        {date ? <span className={styles.right}><small>{dateLabel}</small><b>{date}</b></span> : null}
      </div>
    </div>
  );
}
