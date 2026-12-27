"use client";

import { Fragment, useMemo, useState, type CSSProperties } from "react";

import { categoryRows, GROUP_LABEL, GROUP_ORDER, groupCount, groupTotal, otherGroup, type CategoryRow } from "@/lib/categories";
import { formatMoney } from "@/lib/format";
import type { TransactionSummary } from "@/lib/types";

import CategoryActions from "./CategoryActions";
import CategoryHints from "./CategoryHints";
import CategoryRules from "./CategoryRules";
import { KIND_COLOR, shortName, Sparkline, whole } from "./DashboardShared";
import styles from "./Category.module.css";

const OUT_GROUPS = ["expense", "investment", "liability"];
// Rows of one group before "Show all", and rows of each group when every group is shown.
const FOLD = 10;
const PREVIEW = 5;

type Sort = "amount" | "count" | "name";
const SORTS: Array<[Sort, string]> = [["amount", "Amount"], ["count", "Count"], ["name", "Name"]];

export interface PickedCategory {
  category: string;
  kind: string;
  // True for the transactions that carry no category yet.
  none?: boolean;
}

interface Props {
  data: TransactionSummary;
  // The group chosen on the page ("" = every group).
  group: string;
  onGroup: (kind: string) => void;
  picked?: PickedCategory | null;
  onPick?: (category: string, kind: string, none?: boolean) => void;
  // Called after a rename, merge or move so the page reads everything again.
  onChanged?: () => void;
}

const tone = (kind: string): CSSProperties => ({ "--tone": KIND_COLOR[kind] ?? "var(--c2)" }) as CSSProperties;
const times = (count: number) => `${count} ${count === 1 ? "transaction" : "transactions"}`;
const percent = (part: number, of: number) => (of > 0 ? (part / of) * 100 : 0);
const percentText = (value: number) => (value > 0 && value < 1 ? "<1%" : `${Math.round(value)}%`);

// The Categories view: the groups as cards, then every category of the chosen group as a row that lists its transactions and can be renamed, merged or moved.
export default function CategoryBoard({ data, group, onGroup, picked, onPick, onChanged }: Props) {
  const kinds = useMemo(() => data.byKind ?? [], [data.byKind]);
  const rows = useMemo(() => categoryRows(data.byCategory), [data.byCategory]);
  const [sort, setSort] = useState<Sort>("amount");
  const [find, setFind] = useState("");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const active = GROUP_ORDER.includes(group) ? group : "";
  const out = data.outgoing;
  const months = data.byMonth.length;
  const stack = OUT_GROUPS.map((kind) => ({ kind, amount: groupTotal(kind, kinds, rows) })).filter((part) => part.amount > 0);

  const ordered = (kind: string): CategoryRow[] => {
    const list = rows.filter((row) => row.kind === kind);
    const factor = sort === "name" ? 1 : -1;
    list.sort((a, b) => {
      if (a.none !== b.none) return a.none ? -1 : 1;
      if (sort === "name") return factor * a.label.localeCompare(b.label);
      if (sort === "count") return factor * (a.count - b.count) || b.amount - a.amount;
      return factor * (a.amount - b.amount) || a.label.localeCompare(b.label);
    });
    return list;
  };

  const done = (message: string) => {
    setOpen(null);
    setNotice(message);
    onChanged?.();
  };

  const isPicked = (row: CategoryRow) =>
    !!picked && picked.kind === row.kind && (row.none ? !!picked.none : !picked.none && picked.category.trim().toLowerCase() === row.label.toLowerCase());

  const renderRow = (row: CategoryRow, total: number, list: CategoryRow[]) => {
    const share = percent(row.amount, total);
    const on = isPicked(row);
    const expanded = open === row.key;
    const target = otherGroup(row.kind);
    return (
      <Fragment key={row.key}>
        <li className={`${styles.row} ${on ? styles.rowOn : ""} ${row.none ? styles.rowNone : ""}`} style={tone(row.kind)}>
          <button
            type="button"
            className={styles.rowName}
            onClick={() => onPick?.(row.label, row.kind, row.none)}
            aria-pressed={on}
            title={row.none ? "Transactions that came in without a category" : row.parts.length > 1 ? `${row.label}: ${row.parts.join(", ")}` : row.label}
          >
            <i className={styles.dot} aria-hidden="true" />
            <span>{row.none ? row.label : shortName(row.label)}</span>
            {row.parts.length > 1 && !row.none ? <small>{row.parts.length} names</small> : null}
          </button>
          <span className={styles.share} title={`${share.toFixed(1)}% of ${GROUP_LABEL[row.kind] ?? row.kind}`}>
            <span className={styles.track} aria-hidden="true"><i style={{ width: `${Math.max(Math.min(share, 100), row.amount > 0 ? 1.5 : 0)}%` }} /></span>
            <small>{percentText(share)}</small>
          </span>
          <span className={styles.count}>{row.count}</span>
          <b className={styles.amount}>{formatMoney(row.amount)}</b>
          <span className={styles.trend}><Sparkline values={row.trend} color={KIND_COLOR[row.kind] ?? "var(--c2)"} width={84} height={22} /></span>
          <span className={styles.rowEnd}>
            {row.none ? (
              <button type="button" className={styles.manage} onClick={() => onPick?.(row.label, row.kind, true)}>{on ? "Showing below" : "Sort them"}</button>
            ) : row.locked ? (
              <span className={styles.lockNote} title="Another part of the app (lending, interest, rewards, loans or cards) uses this category, so it keeps its name and group">Fixed</span>
            ) : (
              <button type="button" className={styles.manage} aria-expanded={expanded} onClick={() => { setNotice(""); setOpen(expanded ? null : row.key); }}>
                {expanded ? "Close" : "Change"}
              </button>
            )}
          </span>
        </li>
        {expanded ? (
          <li className={styles.rowActions}>
            <CategoryActions
              row={row}
              siblings={list.filter((other) => other.key !== row.key && !other.none && !other.locked)}
              across={target ? rows.filter((other) => other.kind === target) : []}
              onDone={done}
            />
          </li>
        ) : null}
      </Fragment>
    );
  };

  const section = (kind: string, alone: boolean) => {
    const list = ordered(kind);
    const total = groupTotal(kind, kinds, rows);
    const named = list.filter((row) => !row.none).length;
    const wanted = find.trim().toLowerCase();
    const matching = alone && wanted ? list.filter((row) => row.label.toLowerCase().includes(wanted) || row.parts.some((part) => part.toLowerCase().includes(wanted))) : list;
    const shown = alone ? (all || wanted ? matching : matching.slice(0, FOLD)) : matching.slice(0, PREVIEW);
    return (
      <section key={kind} className={styles.group} aria-label={`${GROUP_LABEL[kind]} categories`} style={tone(kind)}>
        <div className={styles.groupHead}>
          <h4><i className={styles.dot} aria-hidden="true" />{GROUP_LABEL[kind]}</h4>
          <span>{named} {named === 1 ? "category" : "categories"} · {whole(total)}</span>
        </div>
        {list.length === 0 ? (
          <div className={styles.emptyGroup}>
            <p>Nothing in {GROUP_LABEL[kind]} for these dates.</p>
            {kind === "investment" ? <p>A payment counts as an investment when its category is in the Investments group. Any Spending category can be moved here.</p> : null}
          </div>
        ) : (
          <>
            <div className={styles.colHead} aria-hidden="true">
              <span>Category</span>
              <span>Share of {GROUP_LABEL[kind].toLowerCase()}</span>
              <span>Count</span>
              <span>Amount</span>
              <span>{months > 1 ? `${months} months` : "Trend"}</span>
              <span />
            </div>
            <ul className={styles.rows}>{shown.map((row) => renderRow(row, total, list))}</ul>
            {alone && matching.length === 0 ? <p className={styles.hint}>No category matches “{find.trim()}”.</p> : null}
            {alone && !wanted && matching.length > FOLD ? (
              <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll((now) => !now)}>{all ? "Show fewer" : `Show all ${named} categories`}</button>
            ) : null}
            {!alone && list.length > PREVIEW ? (
              <button type="button" className={styles.more} onClick={() => onGroup(kind)}>See all {named} {GROUP_LABEL[kind]} categories</button>
            ) : null}
          </>
        )}
        {kind === "investment" ? <CategoryHints rows={rows} empty={list.length === 0} onDone={done} /> : null}
      </section>
    );
  };

  const shownGroups = active ? [active] : GROUP_ORDER.filter((kind) => rows.some((row) => row.kind === kind) || kind === "investment");

  return (
    <div className={styles.board}>
      <div className={styles.cards} role="tablist" aria-label="Group">
        {GROUP_ORDER.map((kind) => {
          const total = groupTotal(kind, kinds, rows);
          const count = groupCount(kind, kinds, rows);
          const on = active === kind;
          return (
            <button key={kind} type="button" role="tab" aria-selected={on} className={`${styles.card} ${on ? styles.cardOn : ""} ${count === 0 ? styles.cardEmpty : ""}`} style={tone(kind)} onClick={() => { setAll(false); setFind(""); setOpen(null); onGroup(on ? "" : kind); }}>
              <span><i className={styles.dot} aria-hidden="true" />{GROUP_LABEL[kind]}</span>
              <b>{whole(total)}</b>
              <small>{count === 0 ? "Nothing in these dates" : `${times(count)}${kind !== "income" ? ` · ${percentText(percent(total, out))} of money out` : ""}`}</small>
            </button>
          );
        })}
      </div>

      {stack.length > 1 ? (
        <div className={styles.stackWrap}>
          <div className={styles.stack} role="img" aria-label={`Money out ${whole(out)}: ${stack.map((part) => `${GROUP_LABEL[part.kind]} ${percentText(percent(part.amount, out))}`).join(", ")}`}>
            {stack.map((part) => (
              <i key={part.kind} style={{ ...tone(part.kind), flexGrow: part.amount }} title={`${GROUP_LABEL[part.kind]}: ${formatMoney(part.amount)} (${percentText(percent(part.amount, out))} of money out)`} />
            ))}
          </div>
          <small>Money out {whole(out)}</small>
        </div>
      ) : null}

      <div className={styles.tools}>
        <span className={styles.toolsTitle}>{active ? `Categories in ${GROUP_LABEL[active]}` : "Categories of every group"}</span>
        {active ? <button type="button" className={styles.linkBtn} onClick={() => { setAll(false); setFind(""); onGroup(""); }}>Show every group</button> : null}
        <span className={styles.toolsEnd}>
          {active && rows.filter((row) => row.kind === active).length > FOLD ? (
            <input className={styles.find} type="search" placeholder="Find a category" aria-label="Find a category" autoComplete="off" maxLength={60} value={find} onChange={(event) => setFind(event.target.value)} />
          ) : null}
          <span className={styles.sorts} role="group" aria-label="Sort the categories by">
            {SORTS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={sort === key} className={`${styles.sortBtn} ${sort === key ? styles.sortOn : ""}`} onClick={() => setSort(key)}>{label}</button>
            ))}
          </span>
        </span>
      </div>

      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {shownGroups.map((kind) => section(kind, active !== ""))}

      <CategoryRules />
      <p className={styles.hint}>Click a category to list its transactions below. Share is of the group&apos;s total. Rename, merge and move apply to every date.</p>
    </div>
  );
}
