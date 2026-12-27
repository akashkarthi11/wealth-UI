"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { apiPublicPost } from "@/lib/api";
import { LEND_VIEW_API } from "@/lib/constants";

import styles from "./LendViewPanel.module.css";

const decimal = (value: string) => value.replace(/[^\d.]/g, "");

// "I've paid", from the person's own page: the amount, the day, how, and a note. It waits for the owner to confirm; nothing is added until then.
export function PaidForm({ token }: { token: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [method, setMethod] = useState("upi");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!(Number(amount) > 0)) {
      setError("Enter the amount you paid.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await apiPublicPost(LEND_VIEW_API.paid, { token, amount: Number(amount), paidOn: paidOn || undefined, method, note: note.trim() || undefined });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSent(true);
    setOpen(false);
    setAmount("");
    setPaidOn("");
    setNote("");
    router.refresh();
  }

  return (
    <div className={styles.paid}>
      {sent && !open ? <p className={styles.sent} role="status">Sent. It shows as waiting until the owner confirms it.</p> : null}
      {open ? (
        <form className={styles.form} onSubmit={send} noValidate aria-label="I have paid">
          <label className={styles.field}>
            <span>Amount you paid (₹)</span>
            <input className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(decimal(event.target.value))} />
          </label>
          <label className={styles.field}>
            <span>Date you paid (empty is today)</span>
            <input className={styles.input} type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
          </label>
          <label className={styles.field}>
            <span>How</span>
            <select className={styles.input} value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="upi">UPI</option>
              <option value="bank">Bank transfer</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Note (optional)</span>
            <input className={styles.input} type="text" maxLength={200} autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.buttons}>
            <button type="button" className={styles.secondary} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
            <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Sending…" : "Send"}</button>
          </div>
        </form>
      ) : (
        <button type="button" className={styles.primary} onClick={() => { setOpen(true); setSent(false); }}>I&apos;ve paid</button>
      )}
    </div>
  );
}

// A remark on one line or bill share of their own; the owner sees it and can answer.
export function RemarkBox({ token, entryId, shareId }: { token: string; entryId: string | null; shareId: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (body.trim() === "") {
      setError("Write your comment first.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await apiPublicPost(LEND_VIEW_API.remark, { token, entryId: entryId ?? undefined, shareId: shareId ?? undefined, body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setBody("");
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return <button type="button" className={styles.link} onClick={() => setOpen(true)}>Comment</button>;
  }
  return (
    <form className={styles.remarkForm} onSubmit={send} noValidate aria-label="Comment on this line">
      <input className={styles.input} type="text" maxLength={300} autoComplete="off" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Your comment" aria-label="Your comment" />
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className={styles.buttons}>
        <button type="button" className={styles.secondary} onClick={() => { setOpen(false); setError(""); }} disabled={busy}>Cancel</button>
        <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}
