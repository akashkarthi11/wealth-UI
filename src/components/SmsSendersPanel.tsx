"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { SmsSender } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import ConfirmDialog from "./ConfirmDialog";
import Panel from "./Panel";
import StateMessage from "./StateMessage";
import styles from "./SmsSendersPanel.module.css";

const HINT =
  "The SMS sender names every phone reads for each bank. A row means: an SMS whose sender id contains the name is from the bank whose name contains the bank word. " +
  "A name a user suggested from the app works for that user at once and for everyone once it is approved here.";

// Settings > SMS senders (admin). Pending suggestions first with Approve / Reject, then the approved list with Edit / Remove, and a form to add a name directly.
export default function SmsSendersPanel() {
  const { data, loading, error, reload } = useApi<SmsSender[]>(ENDPOINTS.sms.sendersList, {});
  const [busyId, setBusyId] = useState("");
  const [bank, setBank] = useState("");
  const [sender, setSender] = useState("");
  const [editing, setEditing] = useState<{ id: string; bank: string; sender: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [removing, setRemoving] = useState<SmsSender | null>(null);

  async function decide(row: SmsSender, approve: boolean) {
    setBusyId(row.id);
    setMessage(null);
    const result = await apiPost<SmsSender>(ENDPOINTS.sms.sendersDecide, { id: row.id, approve });
    setBusyId("");
    if (result.ok) {
      setMessage({ ok: true, text: `${row.sender} for ${row.bank} ${approve ? "approved. Every phone reads it now." : "rejected."}` });
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyId || !bank.trim() || !sender.trim()) return;
    setBusyId("add");
    setMessage(null);
    const result = await apiPost<SmsSender>(ENDPOINTS.sms.sendersAdd, { bank: bank.trim(), sender: sender.trim() });
    setBusyId("");
    if (result.ok) {
      setMessage({ ok: true, text: `${result.data?.sender ?? sender.trim().toUpperCase()} added for ${result.data?.bank ?? bank.trim()}.` });
      setBank("");
      setSender("");
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busyId || !editing.bank.trim() || !editing.sender.trim()) return;
    setBusyId(editing.id);
    setMessage(null);
    const result = await apiPost<SmsSender>(ENDPOINTS.sms.sendersUpdate, { id: editing.id, bank: editing.bank.trim(), sender: editing.sender.trim() });
    setBusyId("");
    if (result.ok) {
      setMessage({ ok: true, text: `Saved: ${result.data?.sender ?? editing.sender.trim().toUpperCase()} for ${result.data?.bank ?? editing.bank.trim()}.` });
      setEditing(null);
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  async function remove(row: SmsSender) {
    setRemoving(null);
    setBusyId(row.id);
    setMessage(null);
    const result = await apiPost<null>(ENDPOINTS.sms.sendersDelete, { id: row.id });
    setBusyId("");
    if (result.ok) {
      setMessage({ ok: true, text: `${row.sender} for ${row.bank} removed.` });
      if (editing?.id === row.id) setEditing(null);
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  if (loading && !data) return <StateMessage kind="loading" text="Loading sender names…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Sender names could not be loaded."} onRetry={reload} />;

  const pending = data.filter((row) => row.status === "pending");
  const approved = data.filter((row) => row.status === "approved");
  const rejected = data.filter((row) => row.status === "rejected");

  return (
    <Panel page title="SMS senders" hint={HINT} aside={<span className={styles.count}>{pending.length} waiting</span>}>
      <h3 className={styles.group}>Waiting for a decision</h3>
      {pending.length === 0 ? <p className={styles.empty}>Nothing waiting. A user who adds a sender name in the app appears here.</p> : null}
      <ul className={styles.list}>
        {pending.map((row) => (
          <li key={row.id} className={styles.row}>
            <span className={styles.who}>
              <b>{row.sender}</b>
              <small>for {row.bank}{row.suggestedBy ? ` · suggested by ${row.suggestedBy}` : ""}</small>
            </span>
            <span className={styles.actions}>
              <button type="button" className={styles.approve} onClick={() => decide(row, true)} disabled={busyId !== ""}>Approve</button>
              <button type="button" className={styles.reject} onClick={() => decide(row, false)} disabled={busyId !== ""}>Reject</button>
            </span>
          </li>
        ))}
      </ul>

      <h3 className={styles.group}>Add a name</h3>
      <form className={styles.form} onSubmit={add}>
        <input className={styles.input} value={bank} onChange={(e) => setBank(e.target.value)} placeholder="Bank word, e.g. HDFC" maxLength={60} aria-label="Bank word" />
        <input className={styles.input} value={sender} onChange={(e) => setSender(e.target.value.toUpperCase())} placeholder="Sender name, e.g. HDFCBK" maxLength={20} aria-label="Sender name" />
        <button type="submit" className={styles.approve} disabled={busyId !== "" || !bank.trim() || !sender.trim()}>Add</button>
      </form>

      <h3 className={styles.group}>Approved ({approved.length})</h3>
      <ul className={styles.list}>
        {approved.map((row) => (
          <li key={row.id} className={styles.row}>
            {editing?.id === row.id ? (
              <form className={styles.form} onSubmit={saveEdit}>
                <input className={styles.input} value={editing.bank} onChange={(e) => setEditing({ ...editing, bank: e.target.value })} maxLength={60} aria-label="Bank word" autoFocus />
                <input className={styles.input} value={editing.sender} onChange={(e) => setEditing({ ...editing, sender: e.target.value.toUpperCase() })} maxLength={20} aria-label="Sender name" />
                <button type="submit" className={styles.approve} disabled={busyId !== "" || !editing.bank.trim() || !editing.sender.trim()}>Save</button>
                <button type="button" className={styles.reject} onClick={() => setEditing(null)} disabled={busyId !== ""}>Cancel</button>
              </form>
            ) : (
              <>
                <span className={styles.who}>
                  <b>{row.sender}</b>
                  <small>for {row.bank}</small>
                </span>
                <span className={styles.actions}>
                  <button type="button" className={styles.reject} onClick={() => setEditing({ id: row.id, bank: row.bank, sender: row.sender })} disabled={busyId !== ""}>Edit</button>
                  <button type="button" className={styles.danger} onClick={() => setRemoving(row)} disabled={busyId !== ""}>Remove</button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {rejected.length > 0 ? (
        <>
          <h3 className={styles.group}>Rejected ({rejected.length})</h3>
          <ul className={styles.list}>
            {rejected.map((row) => (
              <li key={row.id} className={styles.row}>
                <span className={styles.who}>
                  <b>{row.sender}</b>
                  <small>for {row.bank} · stays refused</small>
                </span>
                <span className={styles.actions}>
                  <button type="button" className={styles.danger} onClick={() => setRemoving(row)} disabled={busyId !== ""}>Remove</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {removing ? (
        <ConfirmDialog title={`Remove ${removing.sender} for ${removing.bank}?`} confirmLabel="Remove" danger onConfirm={() => void remove(removing)} onCancel={() => setRemoving(null)}>
          <p>Phones stop reading SMS from it on their next refresh.</p>
        </ConfirmDialog>
      ) : null}
      {message ? <p className={message.ok ? styles.ok : styles.error} role="status">{message.text}</p> : null}
    </Panel>
  );
}
