"use client";

import { FormEvent, useMemo, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { splitParts } from "@/lib/split";
import type { BillSplit, PeopleOverview, Transaction } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import styles from "./SplitForm.module.css";

interface PersonRow {
  name: string;
  base: string;
}

const paise = (value: string) => Math.round(Number(value) * 100);
// Saved people shown before "more" is tapped.
const FIRST_PEOPLE = 6;

// Splits one transaction with other people. The total is the transaction's amount; saving links the split to it, so the transaction shows as split and each person's share lands in People.
export default function SplitForm({ item, onSaved, onCancel }: { item: Transaction; onSaved: () => void; onCancel: () => void }) {
  const [mode, setMode] = useState<"equal" | "amounts">("equal");
  const [includeMe, setIncludeMe] = useState(true);
  const [tax, setTax] = useState("");
  const [rows, setRows] = useState<PersonRow[]>([]);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data: people, loading: peopleLoading } = useApi<PeopleOverview>(ENDPOINTS.people.list);

  // The saved people still free to add, narrowed by what is typed. Names are compared without case, so nobody is added twice.
  const known = useMemo(() => (people?.people ?? []).filter((person) => !person.hidden).map((person) => person.name), [people]);
  const chosen = useMemo(() => new Set(rows.map((row) => row.name.toLowerCase())), [rows]);
  const typed = query.trim();
  const matches = useMemo(() => known.filter((name) => !chosen.has(name.toLowerCase()) && name.toLowerCase().includes(typed.toLowerCase())), [known, chosen, typed]);
  // A short first list keeps the form short on a phone; typing or "more" shows the rest.
  const shown = typed !== "" || showAll ? matches : matches.slice(0, FIRST_PEOPLE);
  const exact = known.find((name) => name.toLowerCase() === typed.toLowerCase() && !chosen.has(name.toLowerCase()));
  const canAddTyped = typed !== "" && !chosen.has(typed.toLowerCase());

  const add = (name: string) => {
    const clean = name.trim();
    if (clean === "" || chosen.has(clean.toLowerCase())) return;
    setRows((now) => [...now, { name: clean, base: "" }]);
    setQuery("");
  };
  const addTyped = () => add(exact ?? typed);
  // Enter never saves the split by accident. It adds the one saved person that matches, or a new name when none does; with several matches the user taps one.
  const addOnEnter = () => add(exact ?? (matches.length === 1 ? matches[0] : matches.length === 0 ? typed : ""));

  const filled = rows;
  const result = useMemo(
    () => splitParts(paise(String(item.amount)), paise(tax || "0"), mode, includeMe, filled.map((row) => (mode === "amounts" ? (row.base.trim() === "" ? Number.NaN : paise(row.base)) : 0))),
    [item.amount, tax, mode, includeMe, filled],
  );
  const parts = Array.isArray(result) ? result : null;
  const mine = parts && includeMe ? parts[0] : null;
  const others = parts ? (includeMe ? parts.slice(1) : parts) : [];
  const othersOwe = others.reduce((sum, part) => sum + part.base + part.tax, 0) / 100;

  const change = (index: number, patch: Partial<PersonRow>) => setRows((now) => now.map((row, at) => (at === index ? { ...row, ...patch } : row)));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parts || busy) return;
    setBusy(true);
    setError("");
    const saved = await apiPost<BillSplit>(ENDPOINTS.people.splitCreate, {
      transactionId: item.id,
      mode,
      includeMe,
      tax: Number(tax) > 0 ? Number(tax) : undefined,
      people: filled.map((row) => ({ name: row.name.trim(), base: mode === "amounts" ? Number(row.base) : undefined })),
    });
    setBusy(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    onSaved();
  }

  return (
    <form className={styles.form} onSubmit={save} noValidate aria-label="Split this bill">
      <p className={form.title}>Split this bill · {formatMoney(item.amount)}</p>

      <div className={styles.modes} role="group" aria-label="How to split">
        <button type="button" className={`${styles.mode} ${mode === "equal" ? styles.modeOn : ""}`} aria-pressed={mode === "equal"} onClick={() => setMode("equal")}>Equally</button>
        <button type="button" className={`${styles.mode} ${mode === "amounts" ? styles.modeOn : ""}`} aria-pressed={mode === "amounts"} onClick={() => setMode("amounts")}>Set amounts</button>
      </div>

      <label className={styles.check}>
        <input type="checkbox" checked={includeMe} onChange={(event) => setIncludeMe(event.target.checked)} />
        <span>I am part of this bill (I pay a share too)</span>
      </label>

      <div className={form.row}>
        <label className={form.label} htmlFor={`split-tax-${item.id}`}>GST inside the total (optional, ₹)</label>
        <input id={`split-tax-${item.id}`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={tax} onChange={(event) => setTax(event.target.value.replace(/[^\d.]/g, ""))} />
      </div>

      <div className={styles.people}>
        <span className={form.label}>{mode === "amounts" ? "People and their amount before GST" : "People"}</span>
        {rows.length === 0 ? (
          <p className={styles.note}>No one added yet. Tap a name below, or type a new one.</p>
        ) : (
          <ul className={styles.chosen} aria-label="People in this split">
            {rows.map((row, index) => (
              <li key={row.name.toLowerCase()} className={styles.person}>
                <span className={styles.name}>{row.name}</span>
                {mode === "amounts" ? (
                  <input
                    className={`${form.input} ${styles.amount}`}
                    type="text"
                    inputMode="decimal"
                    placeholder="₹"
                    aria-label={`Amount for ${row.name}`}
                    autoComplete="off"
                    value={row.base}
                    onChange={(event) => change(index, { base: event.target.value.replace(/[^\d.]/g, "") })}
                  />
                ) : null}
                <button type="button" className={styles.remove} aria-label={`Remove ${row.name}`} onClick={() => setRows((now) => now.filter((_, at) => at !== index))}>×</button>
              </li>
            ))}
          </ul>
        )}

        {/* The names sit above the box, so they stay in view when the phone keyboard opens under it. */}
        {matches.length > 0 ? (
          <div className={styles.pick} role="group" aria-label="Saved people, tap to add">
            {shown.map((name) => (
              <button key={name} type="button" className={styles.chip} aria-label={`Add ${name}`} onClick={() => add(name)}>
                <span aria-hidden="true">+</span>
                {name}
              </button>
            ))}
            {shown.length < matches.length ? (
              <button type="button" className={`${styles.chip} ${styles.more}`} onClick={() => setShowAll(true)}>{matches.length - shown.length} more</button>
            ) : null}
          </div>
        ) : peopleLoading ? (
          <p className={styles.note}>Loading your people…</p>
        ) : typed !== "" && canAddTyped ? (
          <p className={styles.note}>No saved person matches. Add “{typed}” as a new person.</p>
        ) : null}
        <div className={styles.adder}>
          <input
            className={form.input}
            type="text"
            enterKeyHint="done"
            placeholder="Type a name"
            aria-label="Search people or type a new name"
            autoComplete="off"
            maxLength={80}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              addOnEnter();
            }}
          />
          <button type="button" className={styles.add} disabled={!canAddTyped} onClick={addTyped}>Add</button>
        </div>
      </div>

      {parts ? (
        <ul className={styles.parts} aria-label="Each pays">
          {mine ? (
            <li>
              <span>You</span>
              <b>{formatMoney((mine.base + mine.tax) / 100)}</b>
            </li>
          ) : null}
          {filled.map((row, index) => (
            <li key={`${row.name}-${index}`}>
              <span>{row.name.trim()}</span>
              <b>{formatMoney((others[index].base + others[index].tax) / 100)}</b>
            </li>
          ))}
          <li className={styles.total}>
            <span>Others owe you</span>
            <b>{formatMoney(othersOwe)}</b>
          </li>
        </ul>
      ) : filled.length > 0 ? (
        <p className={styles.hint}>{(result as { error: string }).error}</p>
      ) : null}

      <div className={form.actions}>
        {error ? <span className={form.error} role="alert">{error}</span> : <span />}
        <span className={form.buttons}>
          <button type="button" className={form.secondary} onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="submit" className={form.primary} disabled={!parts || busy}>{busy ? "Saving…" : "Save split"}</button>
        </span>
      </div>
    </form>
  );
}
