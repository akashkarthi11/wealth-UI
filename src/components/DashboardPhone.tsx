"use client";

import { useEffect, useMemo, useState } from "react";

import { categoryRows, GROUP_ORDER, groupCount, groupTotal, otherGroup, type CategoryRow } from "@/lib/categories";
import { formatMoney, formatMonthShort } from "@/lib/format";
import { useBackClose } from "@/lib/useBackClose";
import type { TransactionSummary, TransactionSummaryItem } from "@/lib/types";

import CategoryActions from "./CategoryActions";
import CategoryHints from "./CategoryHints";
import category from "./Category.module.css";
import { compact, KIND_COLOR, KIND_LABEL, KIND_NOUN, shortName, Sparkline } from "./DashboardShared";
import styles from "./TransactionsDashboard.module.css";

const ROWS = 6;
// The short names on the switch: four of them have to fit in a phone's width.
const SEG_LABEL: Record<string, string> = { expense: "Spending", income: "Income", investment: "Invest", liability: "Loans" };

// A bottom sheet over the page: one category with its exact amount, its share, its count and its 12 months, and what can be done to it. Closes on Escape, on the backdrop and on the button.
function Sheet({ item, total, months, siblings, across, onClose, onShow, onDone }: { item: CategoryRow; total: number; months: TransactionSummaryItem[]; siblings: CategoryRow[]; across: CategoryRow[]; onClose: () => void; onShow?: () => void; onDone?: (message: string) => void }) {
  const [changing, setChanging] = useState(false);
  useBackClose(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const kind = item.kind;
  const amount = item.amount;
  const share = total > 0 ? (amount / total) * 100 : 0;
  const trend = item.trend;
  const peak = Math.max(...trend, 0);
  return (
    <>
      <button type="button" className={styles.sheetBackdrop} aria-label="Close details" onClick={onClose} />
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={`${item.label} details`}>
        <i className={styles.grab} aria-hidden="true" />
        <div className={styles.sheetHead}>
          <b>{item.label || "Other"}</b>
          <button type="button" className={styles.sheetClose} onClick={onClose}>Close</button>
        </div>
        <span className={styles.sheetSub}>{KIND_LABEL[kind] ?? kind} · {item.count} {item.count === 1 ? "transaction" : "transactions"}</span>
        <b className={styles.sheetAmount} style={{ color: KIND_COLOR[kind] }}>{formatMoney(amount)}</b>
        <span className={styles.track} aria-hidden="true">
          <i className={styles.fill} style={{ width: `${Math.min(Math.max(share, 1), 100)}%`, background: KIND_COLOR[kind] }} />
        </span>
        <small>{share.toFixed(1)}% of {KIND_NOUN[kind] ?? kind}</small>
        {trend.length > 1 ? (
          <div className={styles.sheetTrend}>
            <Sparkline values={trend} color={KIND_COLOR[kind] ?? "var(--c2)"} width={280} height={44} />
            <div className={styles.sheetMonths} aria-hidden="true">
              <small>{formatMonthShort(months[0]?.label)}</small>
              <small>peak {compact(peak)}</small>
              <small>{formatMonthShort(months[months.length - 1]?.label)}</small>
            </div>
          </div>
        ) : null}
        {onShow ? <button type="button" className={styles.sheetShow} onClick={onShow}>{item.none ? "Show them, to give each a category" : "Show these transactions"}</button> : null}
        {onDone && !item.none && !item.locked ? (
          changing ? (
            <CategoryActions row={item} siblings={siblings} across={across} onDone={onDone} onClose={() => setChanging(false)} />
          ) : (
            <button type="button" className={category.ghost} onClick={() => setChanging(true)}>Rename, merge or move this category</button>
          )
        ) : null}
        {item.locked ? <small>Another part of the app uses this category, so it keeps its name and group.</small> : null}
      </div>
    </>
  );
}

// Design 6: made for a thumb. One big number, one kind at a time with a segmented control, big rows, details in a sheet, then the accounts and the months.
export default function DashboardPhone({ data, period = "", group = "", onPick, onChanged }: { data: TransactionSummary; period?: string; group?: string; onPick?: (category: string, kind: string, none?: boolean) => void; onChanged?: () => void }) {
  const kinds = data.byKind ?? [];
  const every = useMemo(() => categoryRows(data.byCategory), [data.byCategory]);
  // Investments always has its tab, so an empty one says so instead of going missing.
  const present = GROUP_ORDER.filter((key) => key === "investment" || every.some((row) => row.kind === key));
  const [picked, setPicked] = useState("");
  const [open, setOpen] = useState<CategoryRow | null>(null);
  const [all, setAll] = useState(false);
  const [notice, setNotice] = useState("");
  // The group chosen in the list's tabs shows here too.
  useEffect(() => {
    if (GROUP_ORDER.includes(group)) setPicked(group);
  }, [group]);
  const kind = present.includes(picked) ? picked : present[0] ?? "";
  const total = groupTotal(kind, kinds, every);
  const rows = every.filter((row) => row.kind === kind).sort((a, b) => (a.none !== b.none ? (a.none ? -1 : 1) : b.amount - a.amount));
  const shown = all ? rows : rows.slice(0, ROWS);
  const net = data.net;
  const count = groupCount(kind, kinds, every);
  const target = otherGroup(kind);
  const done = (message: string) => {
    setOpen(null);
    setNotice(message);
    onChanged?.();
  };
  const share = data.outgoing > 0 ? Math.round((total / data.outgoing) * 100) : 0;
  const money = (amount: number) => formatMoney(Math.round(amount)).replace(/\.00$/, "");
  // One big number for the tab you are on: the net on Spending, the kind's own total on the others.
  const hero =
    kind === "income"
      ? { label: `Income ${period}`.trim(), value: money(total), color: KIND_COLOR.income, sub: `${count} ${count === 1 ? "transaction" : "transactions"} came in` }
      : kind === "investment" || kind === "liability"
        ? { label: `${KIND_LABEL[kind]} ${period}`.trim(), value: money(total), color: KIND_COLOR[kind], sub: `${share}% of money out` }
        : { label: `Net ${period}`.trim(), value: `${net >= 0 ? "+" : "−"}${money(Math.abs(net))}`, color: net >= 0 ? "var(--green)" : "var(--danger)", sub: `In ${compact(data.incoming)} · Out ${compact(data.outgoing)}` };

  return (
    <div className={styles.phoneBody}>
      <div className={styles.hero}>
        <small>{hero.label}</small>
        <b style={{ color: hero.color }}>{hero.value}</b>
        <small>{hero.sub}</small>
      </div>

      {present.length > 0 ? (
        <>
          <div className={styles.seg} role="tablist" aria-label="Kind of transaction">
            {present.map((key) => (
              <button key={key} type="button" role="tab" aria-selected={key === kind} className={key === kind ? styles.segOn : undefined} onClick={() => { setPicked(key); setAll(false); }}>
                {SEG_LABEL[key] ?? KIND_LABEL[key] ?? key}
              </button>
            ))}
          </div>
          {kind === "expense" ? (
            <div className={styles.phoneTotal}>
              <span>{KIND_LABEL[kind] ?? kind}</span>
              <b>{money(total)}</b>
            </div>
          ) : null}
          <ul className={styles.prows}>
            {shown.map((item) => (
              <li key={item.key}>
                <button type="button" className={styles.prow} onClick={() => { setNotice(""); setOpen(item); }}>
                  <span className={styles.pico} style={item.none ? { background: "transparent", border: "2px dashed var(--muted)", color: "var(--muted)" } : { background: KIND_COLOR[kind] }} aria-hidden="true">{item.none ? "?" : (item.label || "?").trim().charAt(0).toUpperCase()}</span>
                  <span className={styles.pname}>
                    <b>{item.none ? item.label : shortName(item.label)}</b>
                    <small>{item.none ? `${item.count} to sort` : kind === "investment" || kind === "liability" ? `${item.count} ${item.count === 1 ? "payment" : "payments"}` : total > 0 ? `${Math.round((item.amount / total) * 100) || "<1"}% of ${KIND_NOUN[kind] ?? kind}` : ""}</small>
                  </span>
                  <b className={styles.pamount}>{compact(item.amount)}</b>
                </button>
              </li>
            ))}
          </ul>
          {rows.length === 0 ? <p className={category.hint}>Nothing in {KIND_LABEL[kind] ?? kind} for these dates.{kind === "investment" ? " A payment counts as an investment when its category is in the Investments group." : ""}</p> : null}
          {kind === "investment" ? <CategoryHints rows={every} empty={rows.length === 0} onDone={done} /> : null}
          {notice ? <p className={category.notice} role="status">{notice}</p> : null}
          {rows.length > ROWS ? (
            <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll((now) => !now)}>
              {all ? "Show fewer" : `Show all ${rows.filter((row) => !row.none).length} categories`}
            </button>
          ) : null}
        </>
      ) : null}


      {open ? (
        <Sheet
          item={open}
          total={total}
          months={data.byMonth}
          siblings={rows.filter((other) => other.key !== open.key && !other.none && !other.locked)}
          across={target ? every.filter((other) => other.kind === target) : []}
          onClose={() => setOpen(null)}
          onShow={onPick && open.label ? () => { onPick(open.label, open.kind, open.none); setOpen(null); } : undefined}
          onDone={onChanged ? done : undefined}
        />
      ) : null}
    </div>
  );
}
