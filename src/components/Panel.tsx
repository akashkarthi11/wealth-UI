import type { ReactNode } from "react";

import PageHead from "./PageHead";
import styles from "./Panel.module.css";

interface PanelProps {
  title: string;
  hint?: string;
  // Content at the right of the heading (a count, a badge, an action).
  aside?: ReactNode;
  // The first card of a screen: its title, hint and actions become the page heading above the card.
  page?: boolean;
  children?: ReactNode;
}

// The one card every screen section uses: a heading, an optional hint, then the content.
export default function Panel({ title, hint, aside, page = false, children }: PanelProps) {
  if (page) {
    return (
      <div className={styles.page}>
        <PageHead title={title} sub={hint}>{aside}</PageHead>
        {children ? <section className={styles.panel} aria-label={title}>{children}</section> : null}
      </div>
    );
  }
  return (
    <section className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <h2 className={styles.title}>{title}</h2>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </div>
      {children}
    </section>
  );
}
