"use client";

import { FormEvent, KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useBackClose } from "@/lib/useBackClose";

import styles from "./ConfirmDialog.module.css";

export interface ConfirmDialogProps {
  title: string;
  // What happens and what the admin loses; shown before the buttons.
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  // Asks for a written reason; Confirm stays off until one is typed. The reason is kept UI-side only.
  reasonLabel?: string;
  // Asks to type this word exactly (any case) before Confirm turns on.
  typedWord?: string;
  // The caller's own inputs (and its refusal text), under the text. With them the caller says when Confirm may turn on.
  fields?: ReactNode;
  canConfirm?: boolean;
  // Set while the answer is on its way: nothing can be pressed and Confirm shows this text.
  busyLabel?: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

const FOCUSABLE = 'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Mount it only while the question is open. Escape and Cancel close it, focus comes back to what opened it, and Tab stays inside.
export default function ConfirmDialog({ title, children, confirmLabel, cancelLabel = "Cancel", danger = false, reasonLabel, typedWord, fields, canConfirm = true, busyLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const boxRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const busy = busyLabel !== undefined;
  // Nothing closes the question while the answer is on its way.
  const cancel = () => {
    if (!busy) onCancel();
  };
  useBackClose(true, cancel);
  const ready = !busy && canConfirm && (!reasonLabel || reason.trim().length > 0) && (!typedWord || typed.trim().toLowerCase() === typedWord.toLowerCase());

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const scrollLock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Cancel gets the first focus, so Enter cannot confirm by accident.
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = scrollLock;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      cancel();
      return;
    }
    if (event.key !== "Tab" || !boxRef.current) return;
    const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (ready) onConfirm(reason.trim());
  }

  return createPortal(
    <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) cancel(); }}>
      <form ref={boxRef} className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} onKeyDown={onKeyDown} onSubmit={submit} noValidate>
        <h2 id={titleId} className={`${styles.title} ${danger ? styles.titleDanger : ""}`}>{title}</h2>
        <div id={bodyId} className={styles.body}>{children}</div>
        {fields ? <fieldset className={styles.fields} disabled={busy}>{fields}</fieldset> : null}
        {reasonLabel ? (
          <label className={styles.field}>
            <span>{reasonLabel}</span>
            <textarea className={styles.textarea} rows={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
        ) : null}
        {typedWord ? (
          <label className={styles.field}>
            <span>Type <b>{typedWord}</b> to confirm</span>
            <input className={styles.input} type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value)} />
          </label>
        ) : null}
        <div className={styles.actions}>
          <button ref={cancelRef} type="button" className={styles.cancel} disabled={busy} onClick={cancel}>{cancelLabel}</button>
          <button type="submit" className={`${styles.confirm} ${danger ? styles.confirmDanger : ""}`} disabled={!ready}>{busyLabel ?? confirmLabel}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
