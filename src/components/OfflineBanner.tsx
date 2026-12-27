"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./OfflineBanner.module.css";

const OFFLINE_TEXT = "No internet. You are seeing saved data. It will refresh when you are back online.";
const BACK_ONLINE_TEXT = "Back online";
const BACK_ONLINE_MS = 3000;

// In-flow strip above the shell; the live region stays mounted and only its text changes.
export default function OfflineBanner() {
  const [state, setState] = useState<"online" | "offline" | "back">("online");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clear = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    const goOffline = () => {
      clear();
      setState("offline");
    };
    const goOnline = () => {
      clear();
      setState("back");
      timer.current = setTimeout(() => setState("online"), BACK_ONLINE_MS);
    };
    if (!navigator.onLine) goOffline();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      clear();
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const shown = state !== "online";
  return (
    <div className={shown ? `${styles.banner} ${state === "back" ? styles.back : ""}` : styles.hidden}>
      <div role="status" aria-live="polite" className={styles.text}>
        {state === "offline" ? OFFLINE_TEXT : state === "back" ? BACK_ONLINE_TEXT : ""}
      </div>
      {state === "offline" && (
        <button type="button" className={styles.retry} onClick={() => window.location.reload()}>
          Retry
        </button>
      )}
    </div>
  );
}
