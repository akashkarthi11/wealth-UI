"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import Field from "@/components/Field";
import { AlertIcon, KeyIcon, LockIcon, MailIcon } from "@/components/icons";
import { apiPost } from "@/lib/api";
import { ENDPOINTS, PASSWORD_MIN_LENGTH, ROUTES } from "@/lib/constants";

import styles from "../login/login.module.css";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setBusy(true);
    const result = await apiPost(ENDPOINTS.auth.register, { email, password, secretKey });
    setBusy(false);
    if (result.ok) {
      router.replace(ROUTES.overview);
      router.refresh();
      return;
    }
    setError(result.error);
  }

  return (
    <main className={styles.wrap}>
      <section className={styles.card} aria-labelledby="signup-heading">
        <div className={styles.brand}>
          <div className={styles.mark} aria-hidden="true">K</div>
          <div>
            <p className={styles.title}>Portfolio</p>
            <p className={styles.kicker}>Your private wealth ledger</p>
          </div>
        </div>

        <h1 id="signup-heading" className={styles.heading}>Create your account</h1>
        <p className={styles.sub}>You need the access code from the owner to sign up.</p>

        <form onSubmit={submit} noValidate>
          <Field id="email" label="Email" type="email" inputMode="email" autoComplete="username" icon={<MailIcon />} value={email} onChange={setEmail} autoFocus />
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            icon={<LockIcon />}
            value={password}
            onChange={setPassword}
            help={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          />
          <Field id="password-again" label="Confirm password" type="password" autoComplete="new-password" icon={<LockIcon />} value={again} onChange={setAgain} />
          <Field id="access-code" label="Access code" type="password" autoComplete="off" icon={<KeyIcon />} value={secretKey} onChange={setSecretKey} />
          {error ? (
            <p className={styles.error} role="alert">
              <AlertIcon />
              <span>{error}</span>
            </p>
          ) : null}
          <button className={styles.button} type="submit" disabled={busy}>
            {busy ? <span className={styles.spinner} aria-hidden="true" /> : null}
            {busy ? "Creating account…" : "Sign up"}
          </button>
        </form>

        <p className={styles.switch}>
          Already have an account? <Link href={ROUTES.login}>Sign in</Link>
        </p>
      </section>
    </main>
  );
}
