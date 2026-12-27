"use client";

import { useEffect, useState } from "react";

import { GROUP_LABEL, isUncategorised } from "@/lib/categories";
import { formatDay, formatMoney } from "@/lib/format";
import type { Transaction, TransactionKind } from "@/lib/types";

import CategoryPicker from "./CategoryPicker";
import LinkSenderForm from "./LinkSenderForm";
import SplitForm from "./SplitForm";
import SplitView from "./SplitView";
import panel from "./TransactionsPanel.module.css";
import styles from "./TransactionList.module.css";

// The tile of each kind: a symbol and a tone.
const KIND_TILE: Record<TransactionKind, { symbol: string; tone: string }> = {
  income: { symbol: "↙", tone: "in" },
  expense: { symbol: "↗", tone: "out" },
  transfer: { symbol: "⇄", tone: "tr" },
  own_payment: { symbol: "⇄", tone: "tr" },
  investment: { symbol: "⌁", tone: "inv" },
  liability: { symbol: "₹", tone: "out" },
};
const REVIEW_LABEL: Record<string, string> = { pending: "Waiting for review", accepted: "Accepted", dismissed: "Dismissed" };

// Where the entry came from, read from its reference.
function sourceOf(reference: string | null): string {
  if (!reference) return "Added by hand";
  if (reference.startsWith("gmail:")) return "Bank alert";
  if (reference.startsWith("stmt:")) return "Statement";
  return "Imported";
}

const localDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// "Today", "Yesterday", or "Fri, 27 Nov".
function dayLabel(day: string): string {
  const now = new Date();
  if (day === localDay(now)) return "Today";
  if (day === localDay(new Date(now.getTime() - 86400000))) return "Yesterday";
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : day;
}

function monthLabel(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : month;
}

// In is income; out is expense, investment and loan payments; transfers and inactive rows are left out (the same split the dashboard uses).
function flows(rows: Transaction[]): { incoming: number; outgoing: number } {
  let incoming = 0;
  let outgoing = 0;
  for (const row of rows) {
    if (row.inactive) continue;
    if (row.kind === "income") incoming += row.amount;
    else if (row.kind !== "transfer" && row.kind !== "own_payment") outgoing += row.amount;
  }
  return { incoming, outgoing };
}

function Totals({ rows }: { rows: Transaction[] }) {
  const { incoming, outgoing } = flows(rows);
  return (
    <span className={styles.totals}>
      {incoming > 0 ? <em className={styles.in}>+{formatMoney(incoming)}</em> : null}
      {outgoing > 0 ? <em className={styles.out}>−{formatMoney(outgoing)}</em> : null}
    </span>
  );
}

// The time with seconds in Indian time, from the exact time the source gave; empty when there is none.
const timeOf = (iso?: string | null): string => {
  const when = iso ? new Date(iso) : null;
  return when && Number.isFinite(when.getTime()) ? when.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : "";
};

// A row is one button that opens the entry's details under it; its category is a chip that opens the category picker. Delete lives only in the details, behind a confirm.
function Row({ item, open, onToggle, onDelete, onSplit, onChanged, onCategory }: { item: Transaction; open: boolean; onToggle: () => void; onDelete: (id: string) => Promise<string>; onSplit: () => void; onChanged: () => void; onCategory?: (category: string, kind: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [linking, setLinking] = useState(false);
  const [recategorising, setRecategorising] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const none = isUncategorised(item.category);
  // A closed row forgets the open picker.
  useEffect(() => {
    if (!open) setRecategorising(false);
  }, [open]);
  // A cancelled split leaves the bill free to split again; only an active one counts as split.
  const isSplit = item.splitStatus === "active";
  const splittable = !isSplit && !item.inactive && (item.kind === "expense" || item.kind === "investment" || (item.kind === "transfer" && !/received|from/i.test(item.category)));
  const tile = KIND_TILE[item.kind] ?? { symbol: "•", tone: "tr" };
  const sign = item.kind === "income" ? "+" : item.kind === "transfer" || item.kind === "own_payment" ? "" : "−";
  const unassigned = !item.account || item.account === "Unassigned";
  const panelId = `transaction-${item.id}`;
  const facts: Array<[string, string]> = [
    ["Date", formatDay(item.occurredOn)],
    ["Time", timeOf(item.occurredAt)],
    ["Group", GROUP_LABEL[item.kind] ?? item.kind],
    ["Category", none ? "Not categorised" : item.category],
    ["Account", unassigned ? "Not linked to an account" : item.account],
    ["Source", sourceOf(item.externalRef)],
    ["Review", item.inactive ? (item.duplicateOf ? "Duplicate" : "Dismissed") : item.reviewStatus ? (REVIEW_LABEL[item.reviewStatus] ?? item.reviewStatus) : ""],
    ["Split", isSplit ? `Shared with ${item.splitPeople ?? 0} ${item.splitPeople === 1 ? "person" : "people"}${item.splitMode === "equal" ? " equally" : item.splitMode === "amounts" ? " by amounts" : ""}` : ""],
    ["Note", item.duplicateOf ? "Copy of another transaction" : ""],
    ["Reference", item.externalRef ?? ""],
  ];
  async function remove() {
    setBusy(true);
    setError(await onDelete(item.id));
    setBusy(false);
    setAsking(false);
  }
  return (
    <li className={`${styles.row} ${item.inactive ? styles.inactive : ""} ${open ? styles.rowOpen : ""}`}>
      <div
        role="button"
        tabIndex={0}
        className={styles.summary}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            onToggle();
          }
        }}
        aria-expanded={open}
        aria-controls={panelId}
      >
        <span className={`${styles.icon} ${styles[tile.tone]}`} aria-hidden="true">{tile.symbol}</span>
        <span className={styles.copy}>
          <b>
            {item.description || item.category}
            {isSplit ? <span className={panel.splitTag} title="This transaction was split with other people">Split{item.splitPeople ? ` · ${item.splitPeople}` : ""}</span> : null}
          </b>
          <small>
            {item.inactive ? (
              none ? "Not categorised" : item.category
            ) : (
              <button
                type="button"
                className={`${styles.catChip} ${none ? styles.catChipNone : ""}`}
                title={none ? "Give it a category" : "Change the category"}
                aria-expanded={open && recategorising}
                onClick={(event) => {
                  event.stopPropagation();
                  setRecategorising(!(open && recategorising));
                  if (!open) onToggle();
                }}
              >
                {none ? "Add category" : item.category}
              </button>
            )}
            {" · "}
            {unassigned ? <span className={styles.noAccount}>No account</span> : item.account}
            {item.inactive ? (item.duplicateOf ? " · duplicate" : " · dismissed") : item.reviewStatus === "pending" ? " · waiting for review" : ""}
          </small>
        </span>
        <span className={`${styles.amount} ${styles[tile.tone]}`}>{sign}{formatMoney(item.amount)}</span>
      </div>
      {open ? (
        <div id={panelId} className={styles.more}>
          {item.description && item.description.length > 40 ? <p className={styles.fullText}>{item.description}</p> : null}
          <dl className={styles.facts}>
            {facts.filter(([, value]) => value).map(([label, value]) => (
              <div key={label} className={label === "Reference" ? styles.wide : undefined}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {error ? <p className={panel.error} role="alert">{error}</p> : null}
          {splitting ? <SplitForm item={item} onSaved={() => { setSplitting(false); onSplit(); }} onCancel={() => setSplitting(false)} /> : null}
          {linking ? <LinkSenderForm item={item} onClose={() => setLinking(false)} /> : null}
          {recategorising ? <CategoryPicker item={item} onSaved={onChanged} onClose={() => setRecategorising(false)} /> : null}
          {viewing ? <SplitView item={item} onChanged={() => { setViewing(false); onSplit(); }} onClose={() => setViewing(false)} /> : null}
          {asking ? (
            <div className={panel.confirm} role="alertdialog" aria-label="Delete this transaction">
              <p>Delete it? You can restore it for a few seconds.</p>
              <span className={panel.confirmButtons}>
                <button type="button" className={panel.danger} onClick={remove} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
                <button type="button" className={panel.secondary} onClick={() => setAsking(false)} disabled={busy}>Keep</button>
              </span>
            </div>
          ) : (
            <div className={styles.actions}>
              {splittable && !splitting ? <button type="button" className={panel.split} onClick={() => setSplitting(true)}>Add split</button> : null}
              {!item.inactive && !recategorising ? <button type="button" className={panel.split} onClick={() => setRecategorising(true)}>{none ? "Add category" : "Change category"}</button> : null}
              {onCategory && !none ? <button type="button" className={panel.split} onClick={() => onCategory(item.category, item.kind)}>Show all in {item.category}</button> : null}
              {isSplit && !viewing ? <button type="button" className={panel.split} onClick={() => setViewing(true)}>View split</button> : null}
              {(item.kind === "income" || item.kind === "transfer") && !linking ? <button type="button" className={panel.split} onClick={() => setLinking(true)}>Link sender to a person</button> : null}
              <button type="button" className={panel.danger} onClick={() => setAsking(true)}>Delete entry</button>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

interface Props {
  items: Transaction[];
  // Set while older rows are still to come: the last month and day are then incomplete, so their totals are left out.
  cursor: string | null;
  openId: string | null;
  onToggle: (id: string) => void;
  onDelete: (id: string) => Promise<string>;
  onSplit: () => void;
  // Called after a category was changed, so the list is read again.
  onChanged: () => void;
  // Set to give a row a button that narrows the list to its category.
  onCategory?: (category: string, kind: string) => void;
}

// The list, grouped by month and day (each with what came in and went out), newest first. One row's details are open at a time.
export default function TransactionList({ items, cursor, openId, onToggle, onDelete, onSplit, onChanged, onCategory }: Props) {
  const months: Array<{ month: string; days: Array<{ day: string; rows: Transaction[] }> }> = [];
  for (const item of items) {
    const day = item.occurredOn.slice(0, 10);
    const month = day.slice(0, 7);
    let group = months[months.length - 1];
    if (!group || group.month !== month) {
      group = { month, days: [] };
      months.push(group);
    }
    let bucket = group.days[group.days.length - 1];
    if (!bucket || bucket.day !== day) {
      bucket = { day, rows: [] };
      group.days.push(bucket);
    }
    bucket.rows.push(item);
  }
  return (
    <div className={styles.list}>
      {months.map((group, monthIndex) => {
        const lastMonth = monthIndex === months.length - 1;
        const rows = group.days.flatMap((bucket) => bucket.rows);
        return (
          <section key={group.month} className={styles.month} aria-label={monthLabel(group.month)}>
            <div className={styles.monthHead}>
              <b>{monthLabel(group.month)}</b>
              {lastMonth && cursor ? null : <Totals rows={rows} />}
            </div>
            {group.days.map((bucket, dayIndex) => (
              <div key={bucket.day} className={styles.day}>
                <div className={styles.dayHead}>
                  <span>{dayLabel(bucket.day)}</span>
                  {lastMonth && dayIndex === group.days.length - 1 && cursor ? null : <Totals rows={bucket.rows} />}
                </div>
                <ul className={styles.rows}>
                  {bucket.rows.map((item) => (
                    <Row key={item.id} item={item} open={openId === item.id} onToggle={() => onToggle(item.id)} onDelete={onDelete} onSplit={onSplit} onChanged={onChanged} onCategory={onCategory} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
