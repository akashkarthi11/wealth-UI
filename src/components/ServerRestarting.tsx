"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { MESSAGES, RESTART_GIVE_UP_MS, RESTART_RETRY_MS, ROUTES } from "@/lib/constants";

import styles from "./ServerRestarting.module.css";
import StateMessage from "./StateMessage";

// Shown instead of the app while the backend does not answer for a signed-in user. It asks the server again every few seconds and the page returns by itself.
export default function ServerRestarting() {
  const router = useRouter();
  const startedAt = useRef(Date.now());
  const [gaveUp, setGaveUp] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (gaveUp) return undefined;
    const timer = setInterval(() => {
      if (Date.now() - startedAt.current > RESTART_GIVE_UP_MS) {
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, RESTART_RETRY_MS);
    return () => clearInterval(timer);
  }, [gaveUp, round, router]);

  function tryAgain() {
    startedAt.current = Date.now();
    setGaveUp(false);
    setRound((value) => value + 1);
    router.refresh();
  }

  return (
    <main className={styles.wrap}>
      <div className={styles.card}>
        {gaveUp ? (
          <>
            <StateMessage kind="error" text={MESSAGES.stillDown} onRetry={tryAgain} />
            <Link href={ROUTES.login} className={styles.link}>Sign in again</Link>
          </>
        ) : (
          <StateMessage kind="loading" text={MESSAGES.restarting} />
        )}
      </div>
    </main>
  );
}
