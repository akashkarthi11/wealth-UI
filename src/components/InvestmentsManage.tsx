"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Account, Holding } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import Button from "./Button";
import ConfirmDialog from "./ConfirmDialog";
import Mono from "./Mono";
import Notice from "./Notice";
import Panel from "./Panel";
import RowList from "./RowList";
import StateMessage from "./StateMessage";

type Pending = { kind: "account"; account: Account } | { kind: "holding"; holding: Holding };

// Small inline form to change the institution, name and masked id of an account.
function AccountEditForm({ account, onSaved, onCancel }: { account: Account; onSaved: () => void; onCancel: () => void }) {
  const [institution, setInstitution] = useState(account.bankName);
  const [name, setName] = useState(account.accountName);
  const [masked, setMasked] = useState(account.maskedIdentifier ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = institution.trim() !== "" && name.trim() !== "";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<Account>(ENDPOINTS.accounts.update, { accountId: account.id, institution: institution.trim(), name: name.trim(), maskedIdentifier: masked.trim() });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <form className={form.form} onSubmit={save} noValidate>
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor={`manage-inst-${account.id}`}>Bank or platform</label>
          <input id={`manage-inst-${account.id}`} className={form.input} type="text" autoComplete="off" maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} />
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor={`manage-name-${account.id}`}>Account name</label>
          <input id={`manage-name-${account.id}`} className={form.input} type="text" autoComplete="off" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        </div>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor={`manage-mask-${account.id}`}>Account id (masked, optional)</label>
        <input id={`manage-mask-${account.id}`} className={form.input} type="text" autoComplete="off" maxLength={40} value={masked} onChange={(event) => setMasked(event.target.value)} />
      </div>
      <div className={form.actions}>
        {error ? <span className={form.error} role="alert">{error}</span> : <span />}
        <span className={form.buttons}>
          <button type="button" className={form.secondary} onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className={form.primary} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}

// The caller's investment accounts, each with Edit and Delete. A holding is removed from its own row on the screen; the question for it is asked here too.
export default function InvestmentsManage({ accounts, holdings, removing, onRemoveClosed, onChanged }: { accounts: Account[]; holdings: Holding[]; removing: Holding | null; onRemoveClosed: () => void; onChanged: () => void }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [closing, setClosing] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending: Pending | null = closing ? { kind: "account", account: closing } : removing ? { kind: "holding", holding: removing } : null;

  const closeQuestion = () => {
    setError("");
    setClosing(null);
    onRemoveClosed();
  };

  // A refusal stays in the question, so it is read where the owner is looking.
  async function remove() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    const result =
      pending.kind === "account"
        ? await apiPost<Account>(ENDPOINTS.accounts.close, { accountId: pending.account.id })
        : await apiPost<unknown>(ENDPOINTS.investments.closeHolding, { accountId: pending.holding.accountId, instrumentId: pending.holding.instrumentId });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    closeQuestion();
    onChanged();
  }

  const active = accounts.filter((account) => account.status === "active");
  const editing = active.find((account) => account.id === editingId);
  return (
    <Panel title="Accounts" hint="Where your holdings are kept. Change an account's name or remove it here.">
      {editing ? <AccountEditForm key={editing.id} account={editing} onCancel={() => setEditingId(null)} onSaved={() => { setEditingId(null); onChanged(); }} /> : null}
      {active.length === 0 ? (
        <StateMessage kind="empty" text="No investment accounts yet. Use Add account above." />
      ) : (
        <RowList
          label="Investment accounts"
          rows={active.map((account) => {
            const count = holdings.filter((holding) => holding.accountId === account.id && holding.status === "active").length;
            return {
              key: account.id,
              lead: <Mono name={account.bankName} />,
              title: account.accountName,
              sub: [account.bankName, account.maskedIdentifier, `${count} ${count === 1 ? "holding" : "holdings"}`].filter(Boolean).join(" · "),
              action: (
                <>
                  <Button small disabled={busy} onClick={() => setEditingId(editingId === account.id ? null : account.id)} aria-expanded={editingId === account.id}>Edit</Button>
                  <Button small look="danger" disabled={busy} onClick={() => setClosing(account)}>Delete</Button>
                </>
              ),
            };
          })}
        />
      )}
      {pending ? (
        <ConfirmDialog
          title={pending.kind === "account" ? `Delete ${pending.account.accountName}?` : `Delete ${pending.holding.name}?`}
          confirmLabel={busy ? "Deleting…" : "Delete"}
          danger
          onConfirm={() => void remove()}
          onCancel={() => { if (!busy) closeQuestion(); }}
        >
          {pending.kind === "account" ? "This moves the account to Closed accounts. Its history stays." : "This removes the holding from your list. Prices and history stay."}
          {error ? <Notice tone="neg">{error}</Notice> : null}
        </ConfirmDialog>
      ) : null}
    </Panel>
  );
}
