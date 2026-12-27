"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { apiPost, resetApiCache } from "@/lib/api";
import { ACCOUNT_ROUTES, ENDPOINTS, ERROR_CODE, REMOVE_TIMEOUT_MS, ROLE, ROUTES } from "@/lib/constants";
import type { GmailStatus, User } from "@/lib/types";
import { UPI_ID } from "@/lib/upi";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import ConfirmDialog from "./ConfirmDialog";
import cardStyles from "./ConnectionCard.module.css";
import Field from "./Field";
import formStyles from "./GmailAppCard.module.css";
import { LockIcon, MailIcon, UserIcon } from "./icons";
import PageHead from "./PageHead";
import Panel from "./Panel";
import styles from "./ProfilePanel.module.css";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import PasskeyCard from "./PasskeyCard";
import StatementPasswords from "./StatementPasswords";

type Message = { ok: boolean; text: string } | null;

const DATE_FORMATS: Array<[string, string]> = [
  ["short", "27 Nov 2026"],
  ["numeric", "27/11/2026"],
  ["iso", "2026-11-27"],
];
const MOBILE_SHAPE = /^[0-9+ -]{7,20}$/;
const NAME_MAX = 60;
// Refusals decided before anything is touched: only after these does the screen say that nothing was deleted.
const UNTOUCHED: string[] = [ERROR_CODE.wrongCredentials, ERROR_CODE.tooManyAttempts];

// The signed-in user's own page: details, date format and first screen, statement details, password and passkeys, and deleting the account.
export default function ProfilePanel({ user, homes }: { user: User; homes: Array<{ key: string; label: string }> }) {
  return (
    <Stack>
      <PageHead title="My profile" sub="Your details, how dates are shown, statement passwords and how you sign in." />
      <DetailsCard user={user} homes={homes} />
      <StatementCard />
      <PasswordCard />
      <PasskeyCard />
      {(user.role as string) === ROLE.demo ? null : <DeleteCard email={user.email} />}
    </Stack>
  );
}

function DetailsCard({ user, homes }: { user: User; homes: Array<{ key: string; label: string }> }) {
  const router = useRouter();
  const [name, setName] = useState(user.displayName ?? "");
  const [mobile, setMobile] = useState(user.mobile ?? "");
  const [format, setFormat] = useState<string>(user.dateFormat ?? "short");
  const [home, setHome] = useState(user.homeScreen ?? "");
  const [upi, setUpi] = useState(user.upiId ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const changed = name.trim() !== (user.displayName ?? "") || mobile.trim() !== (user.mobile ?? "") || format !== (user.dateFormat ?? "short") || home !== (user.homeScreen ?? "") || upi.trim() !== (user.upiId ?? "");
  const upiOk = upi.trim() === "" || (UPI_ID.test(upi.trim()) && upi.trim().length <= 60);
  const valid = name.trim().length <= NAME_MAX && (mobile.trim() === "" || MOBILE_SHAPE.test(mobile.trim())) && upiOk;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || !valid || busy) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<User>(ENDPOINTS.users.profileSave, { displayName: name.trim(), mobile: mobile.trim(), dateFormat: format === "short" ? "" : format, homeScreen: home, upiId: upi.trim() });
    setBusy(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setMessage({ ok: true, text: "Saved." });
    router.refresh();
  }

  return (
    <Panel title="Your details" hint="Your details and how the app looks for you." aside={<span className={formStyles.badge}>{user.role}</span>}>
      <form className={formStyles.form} onSubmit={save} noValidate>
        <div className={formStyles.full}>
          <p className={styles.email}>{user.email}</p>
        </div>
        <Field id="profile-name" label="Name" type="text" autoComplete="name" icon={<UserIcon />} maxLength={NAME_MAX} value={name} onChange={(next) => { setName(next); setMessage(null); }} help="Shown at the top right and in the menu." />
        <Field id="profile-mobile" label="Mobile" type="text" autoComplete="tel" inputMode="text" icon={<UserIcon />} maxLength={20} value={mobile} onChange={(next) => { setMobile(next); setMessage(null); }} help={mobile.trim() !== "" && !MOBILE_SHAPE.test(mobile.trim()) ? "7 to 20 digits, with plus, space or dash." : "Digits, with an optional + and spaces."} />
        <Field id="profile-upi" label="UPI ID" type="text" autoComplete="off" inputMode="text" icon={<UserIcon />} maxLength={60} value={upi} onChange={(next) => { setUpi(next); setMessage(null); }} placeholder="name@bank" help={!upiOk ? "Looks like name@bank, with no spaces." : "Used for the payment link on a lend, so borrowers pay you straight into your bank account."} />
        <div>
          <label className={styles.label} htmlFor="profile-date">Date format</label>
          <select id="profile-date" className={styles.select} value={format} onChange={(event) => { setFormat(event.target.value); setMessage(null); }}>
            {DATE_FORMATS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <p className={styles.help}>How every date is shown.</p>
        </div>
        <div>
          <label className={styles.label} htmlFor="profile-home">Opens after sign-in</label>
          <select id="profile-home" className={styles.select} value={home} onChange={(event) => { setHome(event.target.value); setMessage(null); }}>
            <option value="">Overview (default)</option>
            {homes.filter((item) => item.key !== "overview").map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <p className={styles.help}>The screen you land on after you sign in.</p>
        </div>
        <div className={`${formStyles.footer} ${formStyles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{changed ? "You have unsaved changes." : ""}</span>}
          <span className={formStyles.buttons}>
            <button type="submit" className={cardStyles.primary} disabled={!changed || !valid || busy}>{busy ? "Saving…" : "Save"}</button>
          </span>
        </div>
      </form>
    </Panel>
  );
}

// The PAN, date of birth and name letters that open locked statements are the same values as in Connections > Gmail: they are kept with the Gmail connection, so Gmail has to be connected first.
function StatementCard() {
  const { data, loading, error, reload } = useApi<GmailStatus>(ENDPOINTS.gmail.status);
  let body;
  if (loading && !data) {
    body = <StateMessage kind="loading" text="Loading…" />;
  } else if (error || !data) {
    body = <StateMessage kind="error" text={error || "Could not be loaded."} onRetry={reload} />;
  } else if (!data.connected) {
    body = <p className={styles.note}>These details are kept with your Gmail connection. <Link href={ROUTES.myConnections} className={styles.link}>Connect Gmail in Connections</Link> first, then set them here.</p>;
  } else {
    body = <StatementPasswords passwordsSet={data.statementPasswordsSet} panSaved={data.panSaved} dobSaved={data.dobSaved} nameSaved={data.nameSaved ?? false} extraLabels={data.extraLabels ?? []} onChanged={reload} />;
  }
  return (
    <Panel title="Statement details" hint="Your PAN, date of birth and the first letters of your name, used only to open your own locked statements. They are saved encrypted.">
      {body}
    </Panel>
  );
}

function PasswordCard() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const mismatch = again !== "" && next !== again;
  const ready = current !== "" && next !== "" && next === again && next !== current;

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<boolean>(ENDPOINTS.users.passwordChange, { currentPassword: current, newPassword: next });
    if (!result.ok) {
      setBusy(false);
      setMessage({ ok: false, text: result.error });
      return;
    }
    setMessage({ ok: true, text: "Password changed. Every session of yours is signed out; sign in again." });
    await apiPost(ENDPOINTS.auth.logout);
    router.replace(ROUTES.login);
    router.refresh();
  }

  return (
    <Panel title="Password" hint="Changing it signs you out everywhere, this device included.">
      <form className={formStyles.form} onSubmit={change} noValidate>
        <div className={formStyles.full}>
          <Field id="profile-current" label="Current password" type="password" autoComplete="current-password" icon={<LockIcon />} value={current} onChange={(value) => { setCurrent(value); setMessage(null); }} />
        </div>
        <Field id="profile-new" label="New password" type="password" autoComplete="new-password" icon={<LockIcon />} value={next} onChange={(value) => { setNext(value); setMessage(null); }} />
        <Field id="profile-again" label="New password again" type="password" autoComplete="new-password" icon={<LockIcon />} value={again} onChange={(value) => { setAgain(value); setMessage(null); }} help={mismatch ? "The two new passwords are not the same." : undefined} />
        <div className={`${formStyles.footer} ${formStyles.full}`}>
          {message ? <span className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</span> : <span className={cardStyles.hintText}>{next !== "" && next === current ? "The new password must be different." : ""}</span>}
          <span className={formStyles.buttons}>
            <button type="submit" className={cardStyles.primary} disabled={!ready || busy}>{busy ? "Changing…" : "Change password"}</button>
          </span>
        </div>
      </form>
    </Panel>
  );
}

// The last card: the user deletes their own account and everything in it, after typing their email and password.
function DeleteCard({ email }: { email: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);

  function edit(set: (value: string) => void, value: string) {
    set(value);
    setError("");
    setLocked(false);
  }

  function close() {
    setOpen(false);
    edit(setTyped, "");
    setPassword("");
  }

  async function remove() {
    setBusy(true);
    setError("");
    const result = await apiPost<boolean>(ENDPOINTS.users.accountDelete, { email: typed.trim(), currentPassword: password }, REMOVE_TIMEOUT_MS);
    if (!result.ok) {
      setBusy(false);
      setLocked(result.code === ERROR_CODE.tooManyAttempts);
      setError(UNTOUCHED.includes(result.code ?? "") ? `${result.error} Nothing was deleted.` : result.error);
      return;
    }
    await apiPost(ENDPOINTS.auth.logout);
    resetApiCache();
    router.replace(ACCOUNT_ROUTES.accountDeleted);
    router.refresh();
  }

  const fields = (
    <>
      <Field id="delete-email" label={<>Type <b>{email}</b> to confirm</>} type="email" inputMode="email" autoComplete="off" icon={<MailIcon />} value={typed} onChange={(value) => edit(setTyped, value)} />
      <Field id="delete-password" label="Current password" type="password" autoComplete="current-password" icon={<LockIcon />} value={password} onChange={(value) => edit(setPassword, value)} />
      {error ? <p className={cardStyles.error} role="alert">{error}</p> : null}
    </>
  );
  return (
    <Panel title="Delete my account" hint="Deletes your account and everything you recorded in Wealth. This cannot be undone.">
      <div className={formStyles.form}>
        <p className={`${styles.note} ${formStyles.full}`}>Your accounts, balances, transactions, investments, people, tax details and AI chats are deleted, together with your sign-in and your Gmail, broker and phone SMS connections. No copy is kept.</p>
        <div className={`${formStyles.footer} ${formStyles.full}`}>
          <span className={cardStyles.hintText}>You confirm with your email and password.</span>
          <span className={formStyles.buttons}>
            <Button look="danger" onClick={() => setOpen(true)}>Delete my account</Button>
          </span>
        </div>
      </div>
      {open ? (
        <ConfirmDialog title="Delete your account for good?" confirmLabel="Delete my account" danger fields={fields} canConfirm={!locked && typed.trim().toLowerCase() === email.toLowerCase() && password !== ""} busyLabel={busy ? "Deleting…" : undefined} onConfirm={() => void remove()} onCancel={close}>
          <p>This deletes your account and everything you recorded: accounts, transactions, balances, investments, people and connections.</p>
          <p>No copy is kept. Wealth cannot bring the account back.</p>
        </ConfirmDialog>
      ) : null}
    </Panel>
  );
}
