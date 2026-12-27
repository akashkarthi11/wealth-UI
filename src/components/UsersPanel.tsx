"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, REMOVE_TIMEOUT_MS } from "@/lib/constants";
import type { RolesOverview, UserAccess, UserRemoved } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import ConfirmDialog from "./ConfirmDialog";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import styles from "./UsersPanel.module.css";

// forGood: the admin ticked that no backup copy is to be kept.
type Ask = { kind: "role"; user: UserAccess; role: string } | { kind: "deactivate"; user: UserAccess } | { kind: "remove"; user: UserAccess; forGood: boolean };

// Every user with their role. The admin can change the role, deactivate a user (no sign-in, data kept) or remove one for good.
// Your own account cannot be changed here (the server refuses it too).
export default function UsersPanel({ currentUserId, isAdmin }: { currentUserId: string; isAdmin: boolean }) {
  const users = useApi<UserAccess[]>(ENDPOINTS.admin.usersList, {});
  const roles = useApi<RolesOverview>(ENDPOINTS.admin.rolesList, {});
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // The select is controlled, so cancelling leaves it on the saved role.
  const [ask, setAsk] = useState<Ask | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  // On a phone the result is below the list, so it is brought into view.
  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [message]);

  async function run(user: UserAccess, call: () => Promise<{ ok: boolean; error: string; text: string }>) {
    setAsk(null);
    setBusyId(user.id);
    setMessage(null);
    const result = await call();
    setBusyId("");
    setMessage({ ok: result.ok, text: result.ok ? result.text : result.error });
    // Reload after a failure too: a slow removal can finish on the server after the screen stopped waiting.
    users.reload();
  }

  const changeRole = (user: UserAccess, role: string) =>
    run(user, async () => {
      const result = await apiPost<UserAccess>(ENDPOINTS.admin.setUserRole, { userId: user.id, role });
      const label = roles.data?.roles.find((item) => item.role === role)?.label ?? role;
      return { ok: result.ok, error: result.error, text: `${user.email} is now ${label}. They were signed out.` };
    });

  const setActive = (user: UserAccess, active: boolean) =>
    run(user, async () => {
      const result = await apiPost<UserAccess>(ENDPOINTS.admin.setUserActive, { userId: user.id, active });
      return { ok: result.ok, error: result.error, text: active ? `${user.email} can sign in again.` : `${user.email} is deactivated and was signed out.` };
    });

  const remove = (user: UserAccess, forGood: boolean) =>
    run(user, async () => {
      const result = await apiPost<UserRemoved>(ENDPOINTS.admin.removeUser, { userId: user.id, email: user.email, forGood }, REMOVE_TIMEOUT_MS);
      const rows = result.data?.rows ?? 0;
      return { ok: result.ok, error: result.error, text: `${user.email} was removed with ${rows} ${rows === 1 ? "record" : "records"}. ${forGood ? "No copy is kept." : "A backup copy is kept."}` };
    });

  if ((users.loading && !users.data) || (roles.loading && !roles.data)) return <StateMessage kind="loading" text="Loading users…" />;
  if (users.error || !users.data) return <StateMessage kind="error" text={users.error || "Users could not be loaded."} onRetry={users.reload} />;
  if (roles.error || !roles.data) return <StateMessage kind="error" text={roles.error || "Roles could not be loaded."} onRetry={roles.reload} />;

  const options = roles.data.roles;
  const hint = isAdmin
    ? "Choose a role for each user. Deactivate stops a user signing in and keeps their data. Remove deletes the user and everything they recorded."
    : "Choose a role for each user. Changing it signs that user out, so the new menus apply as soon as they sign in again.";
  return (
    <Panel
      page
      title="Users"
      hint={hint}
      aside={<span className={styles.count}>{users.data.length} {users.data.length === 1 ? "user" : "users"}</span>}
    >
      <ul className={styles.list}>
        {users.data.map((user) => {
          const own = user.id.toLowerCase() === currentUserId.toLowerCase();
          const active = user.active !== false;
          const busy = busyId === user.id;
          return (
            <li key={user.id} className={`${styles.row} ${active ? "" : styles.off}`}>
              <span className={styles.who}>
                <b>{user.email}</b>
                {own ? <small>You</small> : null}
                {active ? null : <small className={styles.offTag}>Deactivated: cannot sign in</small>}
              </span>
              <span className={styles.controls}>
                <label className={styles.pick}>
                  <span className={styles.srOnly}>Role of {user.email}</span>
                  <select
                    className={styles.select}
                    value={user.role}
                    disabled={own || busy}
                    onChange={(event) => setAsk({ kind: "role", user, role: event.target.value })}
                  >
                    {options.map((role) => (
                      <option key={role.role} value={role.role}>{role.label}</option>
                    ))}
                  </select>
                </label>
                {isAdmin && !own ? (
                  <span className={styles.actions}>
                    {active ? (
                      <button type="button" className={styles.action} disabled={busy} onClick={() => setAsk({ kind: "deactivate", user })}>Deactivate</button>
                    ) : (
                      <button type="button" className={styles.action} disabled={busy} onClick={() => void setActive(user, true)}>Activate</button>
                    )}
                    <button type="button" className={`${styles.action} ${styles.remove}`} disabled={busy} onClick={() => setAsk({ kind: "remove", user, forGood: false })}>
                      {busy ? "Working…" : "Remove"}
                    </button>
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      {ask?.kind === "role" ? (
        <ConfirmDialog title={`Change the role of ${ask.user.email}?`} confirmLabel="Change role" onConfirm={() => void changeRole(ask.user, ask.role)} onCancel={() => setAsk(null)}>
          <p>{ask.user.email} becomes {options.find((item) => item.role === ask.role)?.label ?? ask.role}.</p>
          <p>They are signed out, so the new menus apply when they sign in again.</p>
        </ConfirmDialog>
      ) : null}
      {ask?.kind === "deactivate" ? (
        <ConfirmDialog title={`Deactivate ${ask.user.email}?`} confirmLabel="Deactivate" onConfirm={() => void setActive(ask.user, false)} onCancel={() => setAsk(null)}>
          <p>They are signed out now and cannot sign in until you activate them again.</p>
          <p>Their data stays as it is.</p>
        </ConfirmDialog>
      ) : null}
      {ask?.kind === "remove" ? (
        <ConfirmDialog
          title={`Remove ${ask.user.email} for good?`}
          confirmLabel="Remove user"
          danger
          typedWord={ask.user.email}
          fields={
            <label className={styles.keepNone}>
              <input type="checkbox" checked={ask.forGood} onChange={(event) => setAsk({ ...ask, forGood: event.target.checked })} />
              <span>
                <b>Delete for good, keep no copy</b>
                <small>Use this when the person asked for their account to be deleted.</small>
              </span>
            </label>
          }
          onConfirm={() => void remove(ask.user, ask.forGood)}
          onCancel={() => setAsk(null)}
        >
          <p>This deletes the user and everything they recorded: accounts, transactions, balances, investments, people and connections.</p>
          <p>{ask.forGood ? "No copy is kept. It cannot be undone." : "A backup copy is kept in the database, but the app cannot bring the user back."}</p>
        </ConfirmDialog>
      ) : null}
      {message ? <p ref={messageRef} className={message.ok ? styles.ok : styles.error} role="status">{message.text}</p> : null}
    </Panel>
  );
}
