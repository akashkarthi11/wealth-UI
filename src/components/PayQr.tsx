"use client";

import { useMemo, useState } from "react";

import { qrModules } from "@/lib/qr";
import { qrPngFile, shareOrDownload } from "@/lib/qr-image";

import styles from "./PayQr.module.css";

// The payment QR with a "Save QR image" button: a phone cannot scan its own screen, but every UPI app's scanner can pick a QR image from Photos, and a scanned payment carries no browser-link warning.
export default function PayQr({ uri, fileName }: { uri: string; fileName: string }) {
  const [state, setState] = useState<"" | "saved" | "failed">("");
  const modules = useMemo(() => {
    try {
      return qrModules(uri);
    } catch {
      return null;
    }
  }, [uri]);
  if (!modules) return null;
  const size = modules.length;
  const path = modules.map((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("");

  async function save() {
    const file = await qrPngFile(uri, fileName);
    if (!file) return setState("failed");
    const outcome = await shareOrDownload(file, "Payment QR");
    if (outcome !== "cancelled") setState(outcome === "failed" ? "failed" : "saved");
  }

  return (
    <details className={styles.qr}>
      <summary>Pay by QR instead</summary>
      <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code to pay" shapeRendering="crispEdges">
        <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <button type="button" className={styles.save} onClick={save}>{state === "saved" ? "Saved" : "Save QR image"}</button>
      <p className={styles.hint}>Save it to Photos, open your UPI app's scanner and choose the gallery or upload option, then pick this image. From another phone, just scan the screen.</p>
      {state === "failed" ? <p className={styles.hint}>Could not save. Press and hold the QR and choose Save Image.</p> : null}
    </details>
  );
}
