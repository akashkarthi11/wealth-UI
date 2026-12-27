"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { GROUP_LABEL, otherGroup, type CategoryRow } from "@/lib/categories";
import { ENDPOINTS } from "@/lib/constants";
import type { CategorySetResult } from "@/lib/types";

import styles from "./Category.module.css";

type Mode = "rename" | "merge" | "move";

interface Props {
  row: CategoryRow;
  // The other categories of the same group: what it can be merged into.
  siblings: CategoryRow[];
  // The categories of the other money-out group, so a move takes the spelling already used there.
  across: CategoryRow[];
  start?: Mode;
  onDone: (message: string) => void;
  onClose?: () => void;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

// What can be done to one category: rename it, merge it into another, or move it between Spending and Investments. Each applies to every date and to the rules that use it.
export default function CategoryActions({ row, siblings, across, start = "rename", onDone, onClose }: Props) {
  const target = otherGroup(row.kind);
  const others = [...siblings].sort((a, b) => a.label.localeCompare(b.label));
  const [mode, setMode] = useState<Mode>(start === "move" && !target ? "rename" : start === "merge" && others.length === 0 ? "rename" : start);
  const [name, setName] = useState(row.label);
  const [into, setInto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const typed = name.trim();
  const joins = others.find((other) => sameName(other.label, typed));

  // Every spelling the row stands for keeps its ending: "Travel / stay" renamed to "Trips" becomes "Trips / stay".
  async function send(to: string, toKind?: string): Promise<number | null> {
    setBusy(true);
    setError("");
    let changed = 0;
    for (const part of row.parts) {
      const tail = part.length > row.label.length ? part.slice(row.label.length) : "";
      const result = await apiPost<CategorySetResult>(ENDPOINTS.transactions.categoryRename, { kind: row.kind, from: part, to: `${to}${tail}`, toKind });
      if (!result.ok) {
        setBusy(false);
        setError(result.error);
        return null;
      }
      changed += result.data?.changed ?? 0;
    }
    setBusy(false);
    return changed;
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!typed || busy) return;
    const to = joins ? joins.label : typed;
    const changed = await send(to);
    if (changed === null) return;
    onDone(changed > 0 ? `Done. ${plural(changed, "transaction")} now in “${to}”.` : "Nothing to change: that is already the name.");
  }

  async function merge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!into || busy) return;
    const changed = await send(into);
    if (changed === null) return;
    onDone(`Done. “${row.label}” is now part of “${into}” (${plural(changed, "transaction")}).`);
  }

  async function move() {
    if (!target || busy) return;
    const to = across.find((other) => sameName(other.label, row.label))?.label ?? row.label;
    const changed = await send(to, target);
    if (changed === null) return;
    onDone(`Done. ${plural(changed, "payment")} moved to ${GROUP_LABEL[target]}.`);
  }

  return (
    <div className={styles.actions}>
      <div className={styles.modes} role="tablist" aria-label={`Change the category ${row.label}`}>
        <button type="button" role="tab" aria-selected={mode === "rename"} className={`${styles.mode} ${mode === "rename" ? styles.modeOn : ""}`} onClick={() => setMode("rename")}>Rename</button>
        {others.length > 0 ? (
          <button type="button" role="tab" aria-selected={mode === "merge"} className={`${styles.mode} ${mode === "merge" ? styles.modeOn : ""}`} onClick={() => setMode("merge")}>Merge into another</button>
        ) : null}
        {target ? (
          <button type="button" role="tab" aria-selected={mode === "move"} className={`${styles.mode} ${mode === "move" ? styles.modeOn : ""}`} onClick={() => setMode("move")}>Move to {GROUP_LABEL[target]}</button>
        ) : null}
        {onClose ? <button type="button" className={styles.modeClose} onClick={onClose} disabled={busy}>Close</button> : null}
      </div>

      {mode === "rename" ? (
        <form className={styles.actionForm} onSubmit={rename}>
          <input aria-label={`New name for ${row.label}`} className={styles.input} maxLength={60} autoFocus autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setError(""); }} />
          <button type="submit" className={styles.primary} disabled={busy || typed === ""}>{busy ? "Working…" : joins ? `Merge into ${joins.label}` : "Save name"}</button>
          <p className={styles.hint}>{joins ? `“${joins.label}” already exists in ${GROUP_LABEL[row.kind] ?? row.kind}: the two become one category.` : "Changes the name everywhere it is used."}</p>
        </form>
      ) : null}

      {mode === "merge" ? (
        <form className={styles.actionForm} onSubmit={merge}>
          <select aria-label={`Merge ${row.label} into`} className={styles.input} value={into} onChange={(event) => { setInto(event.target.value); setError(""); }}>
            <option value="">Choose a category…</option>
            {others.map((other) => (
              <option key={other.key} value={other.label}>{other.label}</option>
            ))}
          </select>
          <button type="submit" className={styles.primary} disabled={busy || into === ""}>{busy ? "Working…" : "Merge"}</button>
          <p className={styles.hint}>Every transaction in “{row.label}” goes into the one you choose; “{row.label}” is then gone.</p>
        </form>
      ) : null}

      {mode === "move" && target ? (
        <div className={styles.actionForm}>
          <button type="button" className={styles.primary} onClick={() => void move()} disabled={busy}>{busy ? "Working…" : `Move “${row.label}” to ${GROUP_LABEL[target]}`}</button>
          <p className={styles.hint}>
            {target === "investment"
              ? `Payments in “${row.label}” will count as investments, not as spending.`
              : `Payments in “${row.label}” will count as spending, not as investments.`}{" "}
            New payments that get this category follow. No balance changes.
          </p>
        </div>
      ) : null}

      <p className={styles.hint}>Applies to every date, not only the ones shown, and to the rules that use it.</p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </div>
  );
}
