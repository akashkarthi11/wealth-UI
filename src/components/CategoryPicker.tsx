"use client";

import { FormEvent, useEffect, useState, type CSSProperties } from "react";

import { apiPost } from "@/lib/api";
import { GROUP_LABEL, isLockedCategory, isUncategorised, MONEY_OUT } from "@/lib/categories";
import { ENDPOINTS } from "@/lib/constants";
import type { CategoryName, CategorySetResult, CategorySimilar, Transaction } from "@/lib/types";

import { KIND_COLOR } from "./DashboardShared";
import styles from "./Category.module.css";

const ASK_DELAY_MS = 400;
// Names of one group shown before "More".
const FIRST = 12;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const tone = (kind: string): CSSProperties => ({ "--tone": KIND_COLOR[kind] ?? "var(--c2)" }) as CSSProperties;

// The category of one transaction: pick one of your own (each sits in a group) or type a new one. It can remember the choice for the payee and change the earlier payments too.
// A payment going out can be put in Spending or Investments; any other kind keeps its group.
export default function CategoryPicker({ item, onSaved, onClose }: { item: Transaction; onSaved: () => void; onClose: () => void }) {
  const movable = MONEY_OUT.includes(item.kind);
  const groups = movable ? MONEY_OUT : [item.kind];
  const [text, setText] = useState(isUncategorised(item.category) ? "" : item.category);
  const [kind, setKind] = useState<string>(item.kind);
  const [info, setInfo] = useState<CategorySimilar | null>(null);
  const [names, setNames] = useState<CategoryName[]>([]);
  const [more, setMore] = useState<Record<string, boolean>>({});
  const [makeRule, setMakeRule] = useState(true);
  const [alsoPast, setAlsoPast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const typed = text.trim();
  // Money coming in is received from the payee; anything else is paid to it.
  const incoming = item.kind === "income";

  // What the choice could reach is asked again a moment after the category stops changing; the list of names comes with the first answer.
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      apiPost<CategorySimilar>(ENDPOINTS.transactions.categorySimilar, { id: item.id, category: typed, kind: movable ? kind : undefined }).then((result) => {
        if (!alive) return;
        if (!result.ok || !result.data) {
          setError(result.error);
          return;
        }
        setError("");
        setInfo(result.data);
        const listed = result.data.names ?? [];
        if (listed.length > 0) setNames(listed);
      });
    }, info ? ASK_DELAY_MS : 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // The first answer comes at once; later ones wait for typing to stop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, typed, kind]);

  // The name as it is already spelled in the chosen group, when there is one.
  const exact = names.find((name) => name.kind === kind && same(name.name, typed)) ?? null;
  const category = exact ? exact.name : typed;
  const wanted = exact ? "" : typed.toLowerCase();
  const refused = typed !== "" && isLockedCategory(typed);
  const unchanged = category === item.category.trim() && kind === item.kind;
  const canSave = !busy && typed !== "" && typed.length <= 60 && !refused && !info?.locked && !unchanged;
  const past = alsoPast && makeRule && (info?.count ?? 0) > 0;

  // Typing a name that one group already has chooses that group.
  function type(value: string) {
    setText(value);
    const found = names.filter((name) => same(name.name, value));
    if (found.length === 1) setKind(found[0].kind);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setError("");
    const result = await apiPost<CategorySetResult>(ENDPOINTS.transactions.categorySet, { id: item.id, category, kind: movable ? kind : undefined, makeRule: makeRule && !!info?.payee, alsoPast: past });
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error);
      return;
    }
    const saved = result.data;
    setDone(
      `Saved as ${saved.category}${movable ? ` in ${GROUP_LABEL[kind]}` : ""}.${saved.ruleSaved ? ` ${incoming ? "Money from" : "Payments to"} “${saved.payee}” will get it from now on.` : ""}${saved.changed > 0 ? ` ${saved.changed} earlier ${saved.changed === 1 ? "one" : "ones"} changed too.` : ""}`,
    );
    onSaved();
  }

  if (!info && !error) return <p className={styles.hint}>Looking at this payee…</p>;
  const locked = !!info?.locked;
  return (
    <form className={styles.picker} onSubmit={save} noValidate>
      <div className={styles.pickerHead}>
        <b>{isUncategorised(item.category) ? "Give it a category" : "Change the category"}</b>
        {item.description ? <small>{item.description}</small> : null}
      </div>
      {locked ? <p className={styles.hint}>This one belongs to another ledger (lending, interest, rewards, own transfers or a loan or card), so its category cannot be changed here.</p> : null}

      {!locked && !done ? (
        <>
          <input
            className={`${styles.input} ${styles.pickerInput}`}
            aria-label="Category"
            placeholder="Search your categories, or type a new one"
            value={text}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => type(event.target.value)}
          />
          {groups.map((group) => {
            const own = names.filter((name) => name.kind === group);
            const matching = wanted ? own.filter((name) => name.name.toLowerCase().includes(wanted)) : own;
            const shown = more[group] || wanted ? matching : matching.slice(0, FIRST);
            if (matching.length === 0) return null;
            return (
              <div key={group} className={styles.pickGroup} style={tone(group)}>
                <span><i className={styles.dot} aria-hidden="true" />{GROUP_LABEL[group] ?? group}</span>
                <div className={styles.picks}>
                  {shown.map((name) => {
                    const on = kind === group && same(name.name, typed);
                    return (
                      <button key={name.name} type="button" aria-pressed={on} className={`${styles.pick} ${on ? styles.pickOn : ""}`} title={`${name.name} · used ${name.count} ${name.count === 1 ? "time" : "times"}`} onClick={() => { setText(name.name); setKind(group); }}>
                        {name.name}
                      </button>
                    );
                  })}
                  {!wanted && matching.length > FIRST ? (
                    <button type="button" className={styles.more} aria-expanded={!!more[group]} onClick={() => setMore((now) => ({ ...now, [group]: !now[group] }))}>
                      {more[group] ? "Fewer" : `${matching.length - FIRST} more`}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
          {typed !== "" && !exact && !refused ? (
            <div className={styles.newIn}>
              <span>New category “{typed}”{movable ? " in" : ""}</span>
              {movable
                ? MONEY_OUT.map((group) => (
                    <button key={group} type="button" aria-pressed={kind === group} className={`${styles.pick} ${kind === group ? styles.pickOn : ""}`} style={tone(group)} onClick={() => setKind(group)}>{GROUP_LABEL[group]}</button>
                  ))
                : null}
            </div>
          ) : null}
          {refused ? <p className={styles.error} role="alert">That category is kept for another ledger. Choose another.</p> : null}
          {movable && kind !== item.kind && typed !== "" ? (
            <p className={styles.hint}>It will count as {kind === "investment" ? "an investment, not as spending" : "spending, not as an investment"}. No balance changes.</p>
          ) : null}
          {info?.payee ? (
            <>
              <label className={styles.check}>
                <input type="checkbox" checked={makeRule} onChange={(event) => setMakeRule(event.target.checked)} />
                <span>{incoming ? "Use it for everything received from" : "Use it for every payment to"} <b>{info.payee}</b></span>
              </label>
              {info.ruleCategory && info.ruleCategory !== category ? <p className={styles.hint}>Now “{info.payee}” gets {info.ruleCategory}; this replaces it.</p> : null}
              {makeRule && info.count > 0 ? (
                <label className={styles.check}>
                  <input type="checkbox" checked={alsoPast} onChange={(event) => setAlsoPast(event.target.checked)} />
                  <span>Also change {info.count} earlier {info.count === 1 ? "one" : "ones"} {incoming ? "from" : "to"} {info.payee}</span>
                </label>
              ) : null}
            </>
          ) : info ? (
            <p className={styles.hint}>The text of this transaction names no payee that can be remembered, so only this one changes.</p>
          ) : null}
        </>
      ) : null}

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {done ? <p className={styles.done} role="status">{done}</p> : null}
      <span className={styles.buttons}>
        <button type="button" className={styles.ghost} onClick={onClose} disabled={busy}>{done || locked ? "Close" : "Cancel"}</button>
        {done || locked ? null : <button type="submit" className={styles.primary} disabled={!canSave}>{busy ? "Saving…" : "Save category"}</button>}
      </span>
    </form>
  );
}
