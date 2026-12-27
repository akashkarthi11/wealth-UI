"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import Field from "@/components/Field";
import HealthCheck from "@/components/HealthCheck";
import { AlertIcon, LockIcon, MailIcon } from "@/components/icons";
import { apiPost, resetApiCache } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { passkeysSupported, signInWithPasskey } from "@/lib/passkey";

import styles from "./login.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [canPasskey, setCanPasskey] = useState(false);

  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("expired") === "1");
    setCanPasskey(passkeysSupported());
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await apiPost(ENDPOINTS.auth.login, { email, password });
    setBusy(false);
    if (result.ok) {
      resetApiCache();
      router.replace("/start");
      router.refresh();
      return;
    }
    setError(result.error);
  }

  async function usePasskey() {
    setBusy(true);
    setError("");
    const result = await signInWithPasskey();
    setBusy(false);
    if (result.ok) {
      resetApiCache();
      router.replace("/start");
      router.refresh();
      return;
    }
    setError(result.error);
  }

  return (
    <main className={styles.wrap}>
      <section className={styles.card} aria-labelledby="login-heading">
        <div className={styles.brand}>
          <div className={styles.mark} aria-hidden="true">K</div>
          <div>
            <p className={styles.title}>Portfolio</p>
            <p className={styles.kicker}>Your private wealth ledger</p>
          </div>
        </div>

        <h1 id="login-heading" className={styles.heading}>Welcome back</h1>
        <p className={styles.sub}>Sign in to open your accounts, balances and interest.</p>

        {expired && !error ? <p className={styles.sub} role="status">Your session ended. Sign in again.</p> : null}

        <form onSubmit={submit} noValidate>
          <Field
            id="email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="username"
            icon={<MailIcon />}
            value={email}
            onChange={setEmail}
            autoFocus
          />
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            icon={<LockIcon />}
            value={password}
            onChange={setPassword}
          />
          {error ? (
            <p className={styles.error} role="alert">
              <AlertIcon />
              <span>{error}</span>
            </p>
          ) : null}
          <button className={styles.button} type="submit" disabled={busy}>
            {busy ? <span className={styles.spinner} aria-hidden="true" /> : null}
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {canPasskey ? (
            <button className={`${styles.button} ${styles.passkey}`} type="button" onClick={usePasskey} disabled={busy}>
              Sign in with a passkey
            </button>
          ) : null}
        </form>

        <p className={styles.sub}>Forgot your password? Ask the owner to reset it.</p>

        <p className={styles.switch}>
          New here? <Link href={ROUTES.signup}>Sign up</Link>
        </p>

        <HealthCheck />
      </section>
    </main>
  );
}
