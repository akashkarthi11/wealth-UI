"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { MenuItem, RoleInfo, RoleMenusSaved, RolesOverview } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import AddRoleForm from "./AddRoleForm";
import ConfirmDialog from "./ConfirmDialog";
import { LockIcon } from "./icons";
import Panel from "./Panel";
import styles from "./RolesPanel.module.css";
import StateMessage from "./StateMessage";

type Draft = Record<string, string[]>;

const usersLabel = (count: number) => `${count} ${count === 1 ? "user" : "users"}`;
const sameMenus = (a: string[], b: string[]) => a.length === b.length && a.every((key) => b.includes(key));

// Menus down the left, one column per role, a switch in every cell. A new role is one more column, so the screen stays the same shape.
function Matrix({ roles, menus, onSaved }: { roles: RoleInfo[]; menus: MenuItem[]; onSaved: () => void }) {
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pick, setPick] = useState(roles.find((role) => !role.locked)?.role ?? roles[0]?.role);
  const groups = Array.from(new Set(menus.map((menu) => menu.group)));
  // Every row can be given to any role (the ones that used to be admin only are off until a role is given them).
  const givable = menus.map((menu) => menu.key);
  const menusOf = (role: RoleInfo) => draft[role.role] ?? role.menus;
  const savedOf = (key: string) => roles.find((role) => role.role === key)?.menus ?? [];
  const changedRoles = roles.filter((role) => !role.locked && !sameMenus(menusOf(role), role.menus));
  const emptyRole = changedRoles.find((role) => menusOf(role).length === 0);

  // A submenu cannot be on without its menu: turning one on turns its menu on too, and turning a menu off turns its submenus off.
  const toggle = (role: string, key: string) => {
    setMessage(null);
    const menu = menus.find((item) => item.key === key);
    const submenus = menus.filter((item) => item.parentKey === key).map((item) => item.key);
    setDraft((now) => {
      const current = now[role] ?? savedOf(role);
      if (current.includes(key)) {
        return { ...now, [role]: current.filter((k) => k !== key && !submenus.includes(k)) };
      }
      const turnOn = menu?.parentKey && !current.includes(menu.parentKey) ? [key, menu.parentKey] : [key];
      return { ...now, [role]: [...current, ...turnOn] };
    });
  };
  const [bulk, setBulk] = useState<{ role: RoleInfo; on: boolean } | null>(null);
  const setAll = (role: string, on: boolean) => {
    setMessage(null);
    setBulk(null);
    setDraft((now) => ({ ...now, [role]: on ? givable : [] }));
  };
  const discard = () => {
    setMessage(null);
    setDraft({});
  };

  async function save() {
    setBusy(true);
    setMessage(null);
    let failed = "";
    for (const role of changedRoles) {
      const result = await apiPost<RoleMenusSaved>(ENDPOINTS.admin.updateMenus, { role: role.role, menus: menusOf(role) });
      if (!result.ok) {
        failed = `${role.label}: ${result.error}`;
        break;
      }
    }
    setBusy(false);
    if (failed) {
      setMessage({ ok: false, text: failed });
    } else {
      setMessage({ ok: true, text: "Saved." });
      onSaved();
    }
  }

  const picked = roles.find((role) => role.role === pick) ?? roles[0];

  return (
    <>
      {picked ? (
        <div className={styles.phone}>
          <div className={styles.roleTabs} role="tablist" aria-label="Role">
            {roles.map((role) => (
              <button
                key={role.role}
                type="button"
                role="tab"
                aria-selected={role.role === picked.role}
                className={`${styles.roleTab} ${role.role === picked.role ? styles.roleTabOn : ""}`}
                onClick={() => setPick(role.role)}
              >
                <span className={styles.roleName}>
                  {role.locked ? <LockIcon /> : null}
                  {role.label}
                  {changedRoles.includes(role) ? <i className={styles.dirty} aria-label="Unsaved changes" /> : null}
                </span>
                <small>{usersLabel(role.users)}</small>
              </button>
            ))}
          </div>
          <div className={styles.roleBar}>
            <span>{picked.locked ? "Sees every menu" : `${menusOf(picked).length} of ${givable.length} menus on`}</span>
            {picked.locked ? null : (
              <span className={styles.quick}>
                <button type="button" onClick={() => setBulk({ role: picked, on: true })} disabled={menusOf(picked).length === givable.length}>All on</button>
                <button type="button" onClick={() => setBulk({ role: picked, on: false })} disabled={menusOf(picked).length === 0}>All off</button>
              </span>
            )}
          </div>
          {groups.map((group) => (
            <section key={group}>
              <h4 className={styles.phoneGroup}>{group}</h4>
              <ul className={styles.phoneList}>
                {menus.filter((menu) => menu.group === group).map((menu) => {
                  const lockedCell = picked.locked;
                  const on = picked.locked || menusOf(picked).includes(menu.key);
                  return (
                    <li key={menu.key}>
                      <label className={`${styles.switchRow} ${menu.parentKey ? styles.switchSub : ""} ${lockedCell ? styles.fixed : ""}`}>
                        <span className={styles.switchText}>
                          {menu.label}
                          {!menu.active ? <small className={styles.soon}>soon</small> : null}
                        </span>
                        <input
                          type="checkbox"
                          role="switch"
                          className={styles.switch}
                          checked={on}
                          disabled={lockedCell}
                          onChange={() => toggle(picked.role, menu.key)}
                          aria-label={`${picked.label} can open ${menu.label}`}
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
      <div className={styles.scroll}>
        <table className={styles.matrix}>
          <thead>
            <tr>
              <th scope="col" className={styles.menuHead}>Menu</th>
              {roles.map((role) => (
                <th scope="col" key={role.role} className={styles.roleHead}>
                  <span className={styles.roleName}>
                    {role.locked ? <LockIcon /> : null}
                    {role.label}
                  </span>
                  <small>{usersLabel(role.users)}</small>
                  {role.locked ? (
                    <small className={styles.note}>Sees all</small>
                  ) : (
                    <span className={styles.quick}>
                      <button type="button" onClick={() => setBulk({ role, on: true })} disabled={menusOf(role).length === givable.length}>All</button>
                      <button type="button" onClick={() => setBulk({ role, on: false })} disabled={menusOf(role).length === 0}>None</button>
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group}>
              <tr>
                <th scope="colgroup" colSpan={roles.length + 1} className={styles.groupRow}>{group}</th>
              </tr>
              {menus.filter((menu) => menu.group === group).map((menu) => (
                <tr key={menu.key}>
                  <th scope="row" className={`${styles.menuCell} ${menu.parentKey ? styles.submenuCell : ""}`}>
                    {menu.label}
                    {!menu.active ? <small className={styles.soon}>soon</small> : null}
                  </th>
                  {roles.map((role) => {
                    const lockedCell = role.locked;
                    const on = role.locked || menusOf(role).includes(menu.key);
                    return (
                      <td key={role.role} className={styles.cell}>
                        <label className={`${styles.tick} ${on ? styles.on : ""} ${lockedCell ? styles.fixed : ""}`}>
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={lockedCell}
                            onChange={() => toggle(role.role, menu.key)}
                            aria-label={`${role.label} can open ${menu.label}`}
                          />
                          <span className={styles.mark} aria-hidden="true" />
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      {bulk ? (
        <ConfirmDialog
          title={bulk.on ? `Give ${bulk.role.label} every menu?` : `Take every menu from ${bulk.role.label}?`}
          confirmLabel={bulk.on ? "Tick all" : "Untick all"}
          danger={!bulk.on}
          onConfirm={() => setAll(bulk.role.role, bulk.on)}
          onCancel={() => setBulk(null)}
        >
          <p>{bulk.on ? `Every user with this role can open every menu once you save.` : `Every user with this role loses every menu once you save.`}</p>
          <p>Nothing is saved until you press Save menus; Discard undoes it.</p>
        </ConfirmDialog>
      ) : null}
      {changedRoles.length > 0 || message ? (
        <div className={styles.bar} role="status">
          {message ? (
            <span className={message.ok ? styles.ok : styles.error}>{message.text}</span>
          ) : (
            <span className={emptyRole ? styles.error : styles.unsaved}>
              {emptyRole ? `${emptyRole.label} needs at least one menu.` : `Unsaved changes for ${changedRoles.map((r) => r.label).join(", ")}`}
            </span>
          )}
          {changedRoles.length > 0 ? (
            <span className={styles.barActions}>
              <button type="button" className={styles.discard} onClick={discard} disabled={busy}>Discard</button>
              <button type="button" className={styles.save} onClick={save} disabled={busy || Boolean(emptyRole)}>
                {busy ? "Saving…" : "Save menus"}
              </button>
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export default function RolesPanel() {
  const { data, loading, error, reload } = useApi<RolesOverview>(ENDPOINTS.admin.rolesList, {});
  const [adding, setAdding] = useState(false);
  // Bumped after a save, so the matrix starts again from what is saved. Adding a role does not bump it: unsaved ticks on the other roles are kept.
  const [saves, setSaves] = useState(0);

  if (loading && !data) return <StateMessage kind="loading" text="Loading roles…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Roles could not be loaded."} onRetry={reload} />;
  return (
    <Panel
      page
      title="Menus by role"
      hint="Tick the menus each role can open. A menu left unticked disappears from the app for that role."
      aside={
        <button type="button" className={styles.addRole} onClick={() => setAdding((now) => !now)} aria-expanded={adding}>
          {adding ? "Close" : "+ Add role"}
        </button>
      }
    >
      {adding ? (
        <AddRoleForm
          onAdded={() => {
            setAdding(false);
            reload();
          }}
        />
      ) : null}
      <Matrix
        key={saves}
        roles={data.roles}
        menus={data.menus}
        onSaved={() => {
          setSaves((now) => now + 1);
          reload();
        }}
      />
    </Panel>
  );
}
