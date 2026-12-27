"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { AliasLinkResult, AliasOptions, PeopleOverview, Transaction } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import panel from "./TransactionsPanel.module.css";

// Links the sender of a transaction to a person: the name in its text and, when it has one, its UPI id are remembered for that person, so the next money from the same sender is recognised
// (and asked about as a possible repayment when the person owes you).
export default function LinkSenderForm({ item, onClose }: { item: Transaction; onClose: () => void }) {
  const [options, setOptions] = useState<AliasOptions | null>(null);
  const [personId, setPersonId] = useState("");
  const [useName, setUseName] = useState(true);
  const [useUpi, setUseUpi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const people = useApi<PeopleOverview>(ENDPOINTS.people.list);

  useEffect(() => {
    let alive = true;
    apiPost<AliasOptions>(ENDPOINTS.people.aliasOptions, { id: item.id }).then((result) => {
      if (!alive) return;
      if (!result.ok || !result.data) {
        setError(result.error);
        return;
      }
      setOptions(result.data);
      setPersonId(result.data.personId ?? "");
    });
    return () => {
      alive = false;
    };
  }, [item.id]);

  const list = (people.data?.people ?? []).filter((person) => !person.hidden);
  const chosen = [useName && options?.name ? options.name : "", useUpi && options?.upi ? options.upi : ""].filter(Boolean);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !personId || chosen.length === 0) return;
    setBusy(true);
    setError("");
    const result = await apiPost<AliasLinkResult>(ENDPOINTS.people.aliasLink, { transactionId: item.id, personId, aliases: chosen });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDone(`Saved. Money from ${chosen.join(" or ")} is now recognised as ${result.data?.person ?? "this person"}.`);
  }

  if (!options && !error) return <p className={cardStyles.hintText}>Looking at the sender…</p>;
  return (
    <form onSubmit={save} noValidate style={{ display: "grid", gap: 10, padding: "10px 0" }}>
      <b>Link the sender to a person</b>
      {options ? <small style={{ color: "var(--muted)" }}>{options.description}</small> : null}
      {options?.personName ? <small style={{ color: "var(--muted)" }}>Already recognised as {options.personName}. You can add another name or UPI id for them.</small> : null}
      {options && !options.name && !options.upi ? <small style={{ color: "var(--muted)" }}>This transaction names no sender that can be remembered.</small> : null}
      {options?.name ? (
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={useName} onChange={(event) => setUseName(event.target.checked)} />
          <span>Name: <b>{options.name}</b></span>
        </label>
      ) : null}
      {options?.upi ? (
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={useUpi} onChange={(event) => setUseUpi(event.target.checked)} />
          <span>UPI id: <b>{options.upi}</b></span>
        </label>
      ) : null}
      <label style={{ display: "grid", gap: 4 }}>
        <span>Person</span>
        <select value={personId} onChange={(event) => setPersonId(event.target.value)} style={{ minHeight: 44, padding: "0 10px", color: "var(--text)", background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 10 }}>
          <option value="">Choose a person…</option>
          {list.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </label>
      {error ? <span role="alert" style={{ color: "var(--danger)" }}>{error}</span> : null}
      {done ? <span role="status" style={{ color: "var(--green)" }}>{done}</span> : null}
      <span style={{ display: "flex", gap: 8 }}>
        <button type="button" className={panel.secondary} onClick={onClose} disabled={busy}>{done ? "Close" : "Cancel"}</button>
        {done ? null : <button type="submit" className={panel.split} disabled={busy || !personId || chosen.length === 0}>{busy ? "Saving…" : "Link sender"}</button>}
      </span>
    </form>
  );
}
