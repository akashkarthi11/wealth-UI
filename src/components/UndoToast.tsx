"use client";

import { useEffect } from "react";

import { UNDO_TOAST_MS } from "@/lib/constants";

import styles from "./UndoToast.module.css";

// A short message with a Restore button that closes itself after UNDO_TOAST_MS.
export default function UndoToast({ text, busy, onUndo, onClose }: { text: string; busy: boolean; onUndo: () => void; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [text, onClose]);

  return (
    <div className={styles.toast} role="status">
      <span className={styles.text}>{text}</span>
      <button type="button" className={styles.restore} onClick={onUndo} disabled={busy}>{busy ? "Restoring…" : "Restore"}</button>
    </div>
  );
}
