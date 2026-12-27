import Link from "next/link";
import type { ReactNode } from "react";

import { ChevronIcon } from "./icons";
import styles from "./RowList.module.css";

export interface RowItem {
  key: string;
  // Opens a screen. A row with an `action` is not a link itself.
  href?: string;
  onClick?: () => void;
  // The mark before the text: a Mono, an icon tile or a ring.
  lead?: ReactNode;
  title: ReactNode;
  // The line under the title.
  sub?: ReactNode;
  // An amount or a word at the right; `late` marks it with the crimson edge.
  value?: ReactNode;
  // A small line under the value.
  note?: ReactNode;
  tone?: "pos" | "neg";
  late?: boolean;
  // A button or a chip at the far right.
  action?: ReactNode;
}

function Body({ row, opens }: { row: RowItem; opens: boolean }) {
  return (
    <>
      {row.lead ? <span className={styles.lead}>{row.lead}</span> : null}
      <span className={styles.text}>
        <b>{row.title}</b>
        {row.sub ? <small>{row.sub}</small> : null}
      </span>
      {row.value !== undefined || row.note ? (
        <span className={styles.side}>
          {row.value !== undefined ? <span className={styles.value} data-late={row.late ? "true" : undefined} data-tone={row.tone}>{row.value}</span> : null}
          {row.note ? <small>{row.note}</small> : null}
        </span>
      ) : null}
      {row.action ? <span className={styles.action}>{row.action}</span> : null}
      {opens ? <span className={styles.chevron}><ChevronIcon /></span> : null}
    </>
  );
}

// The list on a card, used on every screen: a mark, a title with a line under it, a value at the right, then a chevron or an action.
// `heading` puts a small label over the rows (a day, a group).
// `wrap` lets a long title run over two lines instead of being cut.
export default function RowList({ rows, label, heading, headingNote, wrap }: { rows: RowItem[]; label: string; heading?: string; headingNote?: ReactNode; wrap?: boolean }) {
  return (
    <div className={styles.block}>
      {heading ? <p className={styles.heading}><span>{heading}</span>{headingNote ? <span>{headingNote}</span> : null}</p> : null}
      <ul className={styles.list} aria-label={label} data-lead={rows.some((row) => row.lead) ? "true" : undefined} data-wrap={wrap ? "true" : undefined}>
        {rows.map((row) => (
          <li key={row.key}>
            {row.href && !row.action
              ? <Link href={row.href} className={styles.row}><Body row={row} opens /></Link>
              : row.onClick && !row.action
                ? <button type="button" className={styles.row} onClick={row.onClick}><Body row={row} opens /></button>
                : <div className={styles.row}><Body row={row} opens={false} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
