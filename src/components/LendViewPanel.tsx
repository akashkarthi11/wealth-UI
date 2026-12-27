import { formatDay, formatMoney } from "@/lib/format";
import type { LendView } from "@/lib/types";

import { PaidForm, RemarkBox } from "./LendViewActions";
import LendViewPay from "./LendViewPay";
import styles from "./LendViewPanel.module.css";

const REQUEST_STATUS: Record<string, string> = { pending: "Waiting for the owner", accepted: "Confirmed", declined: "Not confirmed" };

// What a person sees through their share link: what they owe, and each line with the owner's remarks. Read only.
export default function LendViewPanel({ view, message, token = "" }: { view: LendView | null; message: string; token?: string }) {
  if (!view) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <h1 className={styles.title}>This page is not available</h1>
          <p className={styles.sub}>{message}</p>
          <p className={styles.next}>Ask the sender for a new link.</p>
        </section>
      </main>
    );
  }
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-label="What you owe">
        <p className={styles.brand}>Wealth</p>
        {view.ownerName ? <p className={styles.asker}>{view.ownerName} {view.owed > 0 ? "is asking you for" : "shared this account with you"}</p> : null}
        <p className={styles.eyebrow}>Account of {view.name}{view.payName ? ` · from ${view.payName}` : ""}</p>
        <p className={styles.total}>{formatMoney(view.owed)}</p>
        <p className={styles.sub}>{view.owed > 0 ? "still to pay" : "nothing to pay"} · as of {formatDay(view.asOf)}</p>
        <dl className={styles.kpis}>
          <div>
            <dt>Lent to you</dt>
            <dd>{formatMoney(view.lent)}</dd>
          </div>
          <div>
            <dt>You paid back</dt>
            <dd>{formatMoney(view.repaid)}</dd>
          </div>
        </dl>
      </section>
      <section className={styles.card} aria-label="Lines">
        <h2 className={styles.heading}>Lines</h2>
        {view.items.length === 0 ? <p className={styles.sub}>Nothing recorded yet.</p> : null}
        {view.items.map((item, index) => (
          <div key={`${item.on}-${index}`} className={styles.line}>
            <div className={styles.lineMain}>
              <b>{item.label}</b>
              <small>{formatDay(item.on)}</small>
              {item.writtenOff || item.paid !== null ? (
                <span className={`${styles.badge} ${item.paid ? styles.back : ""}`}>{item.writtenOff ? "Written off" : item.paid ? "Paid" : "Not paid yet"}</span>
              ) : null}
              {item.note ? <small>{item.note}</small> : null}
              {item.comments.map((comment) => (
                <small key={comment.id} className={styles.remark}>
                  <b>{comment.author === "owner" ? "Owner" : "You"}:</b> {comment.body}
                </small>
              ))}
              <RemarkBox token={token} entryId={item.entryId} shareId={item.shareId} />
            </div>
            <b className={`${styles.amount} ${item.direction === "in" ? styles.back : ""} ${item.writtenOff ? styles.off : ""}`}>{formatMoney(item.amount)}</b>
          </div>
        ))}
      </section>
      {view.payUpiId && view.owed > 0 ? <LendViewPay upiId={view.payUpiId} ownerName={view.payName ?? ""} owed={view.owed} token={token} /> : null}
      <section className={styles.card} aria-label="I have paid">
        <h2 className={styles.heading}>Paid something?</h2>
        <p className={styles.sub}>Tell the owner what you paid. It shows as waiting until they confirm it.</p>
        <PaidForm token={token} />
        {view.requests.length > 0 ? (
          <ul className={styles.messages} aria-label="Your messages">
            {view.requests.map((request, index) => (
              <li key={`${request.sentAt}-${index}`}>
                <span>{formatMoney(request.amount)} · {formatDay(request.paidOn)} · {request.method}</span>
                <b className={request.status === "accepted" ? styles.back : undefined}>{REQUEST_STATUS[request.status] ?? request.status}</b>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </main>
  );
}
