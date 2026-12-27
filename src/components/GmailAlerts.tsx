"use client";

import Link from "next/link";

import { formatStamp } from "@/lib/format";
import type { GmailFetchResult } from "@/lib/types";

import cardStyles from "./ConnectionCard.module.css";
import styles from "./GmailAlerts.module.css";
import ResultChips from "./ResultChips";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "Read 12 alerts: 5 saved, 7 already saved, 3 not transactions, 2 sent to To review."
function summary(result: GmailFetchResult): string {
  const parts = [`${result.added} saved`, `${result.duplicates} already saved`, ...(result.mapped ? [`${result.mapped} given their account`] : []), `${plural(result.skipped, "was not recognised", "were not recognised")}`];
  if (result.review > 0) parts.push(`${result.review} sent to To review`);
  return `Read ${plural(result.read, "alert", "alerts")}: ${parts.join(", ")}.`;
}

// What the last read of the bank alert emails found. The read itself runs in the background and is started from the Sync Gmail screen (or the button here); an alert with no doubt is saved to
// the user's transactions at once; one that looks like a duplicate or fake is held on the To review screen. Balances an alert states are shown (and kept for next time), never added to an account balance.
export default function GmailAlerts({ result, busy, error, onRead, lastBalances = [], lastBalancesAt = null, hideReviewLink = false }: {
  result: GmailFetchResult | null;
  busy: boolean;
  error?: string;
  onRead: () => void;
  lastBalances?: string[];
  lastBalancesAt?: string | null;
  hideReviewLink?: boolean;
}) {
  const review = result?.review ?? 0;
  // What the last read found, or what an earlier read kept (saved with the connection, so it is here next time).
  const balances = result?.balancesSeen ?? lastBalances;

  return (
    <section className={styles.alerts} aria-label="Bank alerts">
      <div className={styles.head}>
        <h3>Bank alerts</h3>
        <button type="button" className={`${cardStyles.primary} ${styles.read}`} onClick={onRead} disabled={busy}>{busy ? "Reading…" : "Read bank alerts"}</button>
      </div>
      <p className={styles.hint}>Alerts are saved to your transactions at once. Only one that looks like a duplicate or fake waits on the To review screen.</p>
      {error ? <p className={cardStyles.error} role="status">{error}</p> : null}
      {result ? (
        <ResultChips
          summary={summary(result)}
          items={[
            { label: "read", value: result.read },
            { label: "saved", value: result.added, tone: "good" },
            { label: "already saved", value: result.duplicates },
            ...(result.mapped ? [{ label: "given an account", value: result.mapped }] : []),
            ...(result.skipped ? [{ label: "not recognised", value: result.skipped }] : []),
            { label: "to review", value: result.review },
          ]}
        />
      ) : null}
      {(result?.unread ?? []).length > 0 ? (
        <div className={styles.balances} role="status">
          <b>Bank mails not turned into a transaction</b>
          <small>The reader does not know these wordings. Add the transaction by hand, or send the wording so it can be learned.</small>
          <ul>
            {(result?.unread ?? []).map((line, index) => (
              <li key={`${index}-${line}`}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {review > 0 && !hideReviewLink ? <Link href="/data-quality" className={styles.more}>Review {plural(review, "alert", "alerts")} on To review ›</Link> : null}
      {balances.length > 0 ? (
        <div className={styles.balances}>
          <b>Balances seen in alerts{!result?.balancesSeen && lastBalancesAt ? ` · read ${formatStamp(lastBalancesAt)}` : ""}</b>
          <small>Kept for next time. For reference only: not added to your account balances.</small>
          <ul>
            {balances.map((line, index) => (
              <li key={`${index}-${line}`}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
