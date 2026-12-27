"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { apiGet } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { qrModules } from "@/lib/qr";
import { qrPngFile, shareOrDownload } from "@/lib/qr-image";
import type { Person, User } from "@/lib/types";
import { payPageUrl, upiUri } from "@/lib/upi";

import form from "./AddAccountForm.module.css";
import styles from "./LendPayLink.module.css";

const decimal = (value: string) => value.replace(/[^\d.]/g, "");
const PROFILE_ROUTE = "/profile";

// A payment link for what one person owes: it carries the owner's UPI ID (from the profile) and the amount (what is left, or any amount typed here). The borrower opens it on their phone and pays from
// their own UPI app straight to the owner's bank account; the SMS import then matches the payment to this person. The QR code holds the UPI address itself, so any UPI app can scan it.
export default function LendPayLink({ person }: { person: Person }) {
  const [owner, setOwner] = useState<User | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [amount, setAmount] = useState(person.owed > 0 ? person.owed.toFixed(2) : "");
  const [copied, setCopied] = useState<"" | "link" | "upi" | "failed">("");
  const [canShare, setCanShare] = useState(false);
  const [qrState, setQrState] = useState<"" | "shared" | "downloaded" | "failed">("");

  useEffect(() => {
    let alive = true;
    apiGet<{ user: User | null }>(ENDPOINTS.auth.me).then((result) => {
      if (!alive) return;
      const user = result.ok ? (result.data?.user ?? null) : null;
      setOwner(user);
      setState(user ? "ready" : "error");
    });
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => {
      alive = false;
    };
  }, []);

  const upiId = owner?.upiId ?? "";
  const value = Number(amount) > 0 ? Number(amount) : null;
  const request = useMemo(() => ({ upiId, name: owner?.displayName?.trim() ?? "", amount: value, note: "Repayment" }), [upiId, owner?.displayName, value]);
  const link = useMemo(() => (upiId && typeof window !== "undefined" ? payPageUrl(window.location.origin, request) : ""), [upiId, request]);
  const uri = useMemo(() => (upiId ? upiUri(request) : ""), [upiId, request]);
  const modules = useMemo(() => {
    if (!uri) return null;
    try {
      return qrModules(uri);
    } catch {
      return null;
    }
  }, [uri]);

  async function copy(kind: "link" | "upi", text: string) {
    setCopied((await copyText(text)) ? kind : "failed");
  }

  async function share() {
    try {
      await navigator.share({ title: "Payment link", text: `${value ? `Please pay ${formatMoney(value)}` : "Please pay"} to ${owner?.displayName?.trim() || upiId}`, url: link });
    } catch {
      // closed without sharing
    }
  }

  async function shareQr() {
    const file = await qrPngFile(uri, `pay-${person.name.replace(/[^\w-]+/g, "-").toLowerCase()}`);
    if (!file) return setQrState("failed");
    const outcome = await shareOrDownload(file, "Payment QR", `${value ? `Please pay ${formatMoney(value)}` : "Please pay"} to ${owner?.displayName?.trim() || upiId}: scan this QR in your UPI app (or pick it from the gallery in the scanner).`);
    if (outcome !== "cancelled") setQrState(outcome);
  }

  const path = modules ? modules.map((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("") : "";
  const size = modules ? modules.length : 0;

  return (
    <div className={styles.box} role="group" aria-label={`Payment link for ${person.name}`}>
      <p className={form.title}>Payment link for {person.name}</p>
      {state === "loading" ? <p className={form.hint}>Loading…</p> : null}
      {state === "error" ? <p className={form.hint}>Could not load your profile. Try again in a moment.</p> : null}
      {state === "ready" && !upiId ? (
        <p className={form.hint}>
          Add your UPI ID first: <Link href={PROFILE_ROUTE} className={styles.link}>My profile</Link>, then come back here. The money will go to the bank account behind that UPI ID.
        </p>
      ) : null}
      {state === "ready" && upiId ? (
        <>
          <p className={form.hint}>
            {person.name} pays from their own UPI app, and it goes straight to <b>{upiId}</b>. The amount starts at what is left; change it for a part payment.
          </p>
          <label className={styles.label} htmlFor={`pay-amount-${person.id}`}>Amount (₹)</label>
          <input id={`pay-amount-${person.id}`} className={styles.input} inputMode="decimal" value={amount} onChange={(event) => { setAmount(decimal(event.target.value)); setCopied(""); }} placeholder="Any amount" />
          {modules ? (
            <div className={styles.qr}>
              <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code of the payment link" shapeRendering="crispEdges">
                <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#fff" />
                <path d={path} fill="#000" />
              </svg>
              <small>Scan with any UPI app</small>
              <button type="button" className={form.secondary} onClick={shareQr}>{qrState === "shared" ? "Shared" : qrState === "downloaded" ? "Downloaded" : "Share QR image"}</button>
              <small>Send the picture on WhatsApp: {person.name} picks it from the gallery in their UPI app's scanner, with no link to open.</small>
              {qrState === "failed" ? <small>Could not make the image. Press and hold the QR and choose Save Image.</small> : null}
            </div>
          ) : null}
          <div className={styles.linkBox}>
            <input readOnly value={link} aria-label="Payment link" onFocus={(event) => event.currentTarget.select()} />
          </div>
          <div className={form.buttons}>
            <button type="button" className={form.secondary} onClick={() => copy("upi", uri)}>{copied === "upi" ? "Copied" : "Copy UPI address"}</button>
            {canShare ? <button type="button" className={form.secondary} onClick={share}>Share</button> : null}
            <button type="button" className={form.primary} onClick={() => copy("link", link)}>{copied === "link" ? "Copied" : "Copy link"}</button>
          </div>
          {copied === "failed" ? <p className={form.hint}>Could not copy automatically. Press and hold the link, choose Select all, then Copy.</p> : null}
        </>
      ) : null}
    </div>
  );
}
