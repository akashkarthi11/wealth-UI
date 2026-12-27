"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { categoryRows, GROUP_LABEL, NOT_CATEGORISED } from "@/lib/categories";
import { ENDPOINTS, UNDO_TOAST_MS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import { transactionsCsv } from "@/lib/transactionsCsv";
import type { AccountsOverview, Transaction, TransactionKind, TransactionPage, TransactionSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import Button from "./Button";
import { PlusIcon } from "./icons";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import CategoryHints from "./CategoryHints";
import CategoryRules from "./CategoryRules";
import TransactionList from "./TransactionList";
import TransactionsDashboard from "./TransactionsDashboard";
import UndoToast from "./UndoToast";
import styles from "./TransactionsPanel.module.css";

const KINDS: Array<[TransactionKind, string]> = [["income", "Income"], ["expense", "Expense"], ["transfer", "Transfer"], ["own_payment", "Own payment"], ["investment", "Investment"], ["liability", "Liability"]];
// The groups above the list, in the order and with the names the dashboard's Categories view uses.
const KIND_TABS: Array<[string, string]> = [["", "All"], ...["expense", "investment", "liability", "income", "transfer", "own_payment"].map((kind): [string, string] => [kind, GROUP_LABEL[kind]])];
const KIND_LABEL = Object.fromEntries(KINDS) as Record<TransactionKind, string>;
const PAGE = 50;

// A day as YYYY-MM-DD in the browser's own day.
const dayOf = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const today = () => dayOf(new Date());
const daysAgo = (days: number) => dayOf(new Date(Date.now() - days * 86400000));
const monthStart = () => today().slice(0, 8) + "01";
const pad = (value: number) => String(value).padStart(2, "0");
// Calendar ranges from the browser's own day; the financial year runs April to March.
const lastMonth = (): [string, string] => {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  return [`${first.getFullYear()}-${pad(first.getMonth() + 1)}-01`, `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`];
};
const fyStartYear = () => { const now = new Date(); return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; };
const thisFy = (): [string, string] => [`${fyStartYear()}-04-01`, ""];
const lastFy = (): [string, string] => [`${fyStartYear() - 1}-04-01`, `${fyStartYear()}-03-31`];
const DATE_PRESETS: Array<[string, () => [string, string]]> = [["Last month", lastMonth], ["This FY", thisFy], ["Last FY", lastFy]];

interface Filters {
  q: string;
  kind: string;
  accountId: string;
  from: string;
  to: string;
}
// A category chosen in the dashboard or on a row: the list shows only its transactions.
interface Pick {
  category: string;
  kind: string;
  none?: boolean;
}
const NONE: Filters = { q: "", kind: "", accountId: "", from: "", to: "" };
const EXPORT_CAP = 20000;

// The address query for a filter state.
function queryOf(filters: Filters, pick: Pick | null): string {
  const next = new URLSearchParams();
  if (filters.q) next.set("q", filters.q);
  if (filters.kind) next.set("kind", filters.kind);
  if (filters.accountId) next.set("account", filters.accountId);
  next.set("from", filters.from);
  next.set("to", filters.to);
  if (pick) {
    if (pick.none) next.set("uncategorised", "1");
    else next.set("category", pick.category);
    next.set("categoryKind", pick.kind);
  }
  return next.toString();
}

// The category the list is narrowed to, read from the address; none = the transactions that carry no category yet.
function pickOf(params: { get: (key: string) => string | null }): Pick | null {
  const kind = params.get("categoryKind") ?? "";
  if (params.get("uncategorised")) return { category: NOT_CATEGORISED, kind, none: true };
  const category = params.get("category");
  return category ? { category, kind } : null;
}

const URL_KEYS = ["q", "kind", "account", "from", "to", "category", "uncategorised"];
const samePick = (a: Pick | null, b: Pick | null) => a?.category === b?.category && a?.kind === b?.kind && !!a?.none === !!b?.none;

// The form that adds an entry, opened by the + icon in the heading. An entry typed in here counts at once.
function AddEntry({ accounts, onSaved, onClose }: { accounts: Array<{ id: string; label: string }>; onSaved: () => void; onClose: () => void }) {
  const [kind, setKind] = useState<TransactionKind>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Number(amount) > 0 && category.trim() !== "" && date !== "";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<Transaction>(ENDPOINTS.transactions.create, {
      kind,
      amount: Number(amount),
      category: category.trim(),
      description: description.trim(),
      accountId: accountId || undefined,
      date,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
    setAmount("");
    setCategory("");
    setDescription("");
    onSaved();
  }

  return (
    <form id="add-entry" className={form.form} onSubmit={save} noValidate>
      <p className={form.title}>Add an entry</p>
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor="entry-kind">Kind</label>
          <select id="entry-kind" className={form.input} value={kind} onChange={(event) => setKind(event.target.value as TransactionKind)}>
            {KINDS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor="entry-amount">Amount (₹)</label>
          <input id="entry-amount" className={form.input} type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} autoFocus />
        </div>
      </div>
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor="entry-category">Category</label>
          <input id="entry-category" className={form.input} type="text" autoComplete="off" maxLength={60} value={category} onChange={(event) => setCategory(event.target.value)} />
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor="entry-date">Date</label>
          <input id="entry-date" className={form.input} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor="entry-account">Account</label>
        <select id="entry-account" className={form.input} value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">Unassigned</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>{account.label}</option>
          ))}
        </select>
      </div>
      <div className={form.row}>
        <label className={form.label} htmlFor="entry-description">Description (optional)</label>
        <input id="entry-description" className={form.input} type="text" autoComplete="off" maxLength={180} value={description} onChange={(event) => setDescription(event.target.value)} />
      </div>
      <div className={form.actions}>
        {error ? <span className={form.error} role="alert">{error}</span> : <span />}
        <span className={form.buttons}>
          <button type="button" className={form.secondary} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={form.primary} disabled={!ready || busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}

// Every transaction, newest first, 50 at a time: the search, kind, account and dates narrow the list in the database, and "Load more" continues it.
export default function TransactionsPanel() {
  // Opens on this month; the date chips and fields change it, and "All time" shows everything.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The URL query holds the filters; with none in it the view opens on this month.
  const [filters, setFilters] = useState<Filters>(() => {
    if (!URL_KEYS.some((key) => params.has(key))) return { ...NONE, from: monthStart() };
    return { q: params.get("q") ?? "", kind: params.get("kind") ?? "", accountId: params.get("account") ?? "", from: params.get("from") ?? "", to: params.get("to") ?? "" };
  });
  const [items, setItems] = useState<Transaction[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ fetchedAt: string | null; stale: boolean }>({ fetchedAt: null, stale: false });
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  // One entry's details are open at a time.
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // A category picked in the dashboard or on a row: the list below shows only its transactions, while the dashboard keeps the whole period.
  const [pick, setPick] = useState<Pick | null>(() => pickOf(params));
  // The dashboard's summary once it is read: the empty list uses it to say where the money of a group is.
  const [summary, setSummary] = useState<TransactionSummary | null>(null);
  const { data: accountsData } = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const accounts = useMemo(
    () => [...(accountsData?.banks.flatMap((bank) => bank.accounts) ?? []), ...(accountsData?.investmentAccounts ?? [])].map((account) => ({ id: account.id, label: `${account.bankName} · ${account.accountName}` })),
    [accountsData],
  );
  // The dashboard keeps the whole period and every group: the group chosen narrows its Categories view and the list.
  const dashFilters = useMemo(() => ({ ...filters, kind: "" }), [filters]);
  const filtered = Object.values(filters).some((value) => value !== "") || pick !== null;
  const body = useMemo(
    () => ({ size: PAGE, q: filters.q.trim() || undefined, kind: pick?.kind || filters.kind || undefined, category: pick && !pick.none ? pick.category : undefined, uncategorised: pick?.none ? true : undefined, accountId: filters.accountId || undefined, from: filters.from || undefined, to: filters.to || undefined }),
    [filters, pick],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // The search waits a moment after the last key so each letter does not read the table.
    const timer = setTimeout(async () => {
      const result = await apiPost<TransactionPage>(ENDPOINTS.transactions.list, body);
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError("");
      setItems((result.data?.items ?? []).filter((row) => !pending.current.has(row.id)));
      setCursor(result.data?.nextCursor ?? null);
      setMeta({ fetchedAt: result.data?.fetchedAt ?? null, stale: result.data?.stale ?? false });
    }, filters.q ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [body, filters.q, tick]);

  // Keep the filters in the address so the view can be bookmarked; replace, so no history entry and no reload.
  const written = useRef(new Set<string>());
  useEffect(() => {
    const text = queryOf(filters, pick);
    if (text !== window.location.search.replace(/^\?/, "")) {
      written.current.add(text);
      router.replace(`${pathname}?${text}`, { scroll: false });
    }
  }, [filters, pick, pathname, router]);

  // Back/forward: take the filters from the address; our own writes are skipped so the two effects never loop.
  const paramsText = params.toString();
  useEffect(() => {
    if (written.current.delete(paramsText)) return;
    const hasAny = URL_KEYS.some((key) => params.has(key));
    const nextFilters: Filters = hasAny ? { q: params.get("q") ?? "", kind: params.get("kind") ?? "", accountId: params.get("account") ?? "", from: params.get("from") ?? "", to: params.get("to") ?? "" } : { ...NONE, from: monthStart() };
    const nextPick = pickOf(params);
    setFilters((now) => (queryOf(now, null) === queryOf(nextFilters, null) ? now : nextFilters));
    setPick((now) => (samePick(now, nextPick) ? now : nextPick));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsText]);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  const [exporting, setExporting] = useState<number | null>(null);
  const [exported, setExported] = useState("");

  // Downloads every row under the current filters, paging with the cursor like "Load more", up to EXPORT_CAP rows.
  async function exportCsv() {
    if (exporting !== null) return;
    setExported("");
    setExporting(0);
    const rows: Transaction[] = [];
    const seen = new Set<string>();
    let next: string | null | undefined;
    let first = true;
    while ((first || next) && rows.length < EXPORT_CAP) {
      const result: Awaited<ReturnType<typeof apiPost<TransactionPage>>> = await apiPost<TransactionPage>(ENDPOINTS.transactions.list, first ? body : { ...body, cursor: next });
      first = false;
      if (!result.ok) {
        setError(result.error);
        setExporting(null);
        return;
      }
      for (const row of result.data?.items ?? []) {
        if (seen.has(row.id) || row.inactive || pending.current.has(row.id)) continue;
        seen.add(row.id);
        rows.push(row);
      }
      next = result.data?.nextCursor ?? null;
      setExporting(rows.length);
    }
    const blob = new Blob([transactionsCsv(rows, (kind) => KIND_LABEL[kind] ?? kind)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transactions-${today()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExporting(null);
    setExported(`Exported ${rows.length} rows`);
  }
  // On a phone the kind, account and date fields are folded behind a Filters button; on a wide screen they are always shown.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // On a phone the dashboard is folded behind a button so the filters and the list come first.
  const [summaryOpen, setSummaryOpen] = useState(false);

  async function loadMore() {
    if (!cursor || more) return;
    setMore(true);
    const result = await apiPost<TransactionPage>(ENDPOINTS.transactions.list, { ...body, cursor });
    setMore(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setItems((now) => [...now, ...(result.data?.items ?? []).filter((row) => !pending.current.has(row.id))]);
    setCursor(result.data?.nextCursor ?? null);
  }

  // The next 50 load by themselves as the end of the list comes into view; the button stays for keyboards.
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  useEffect(() => {
    const end = sentinel.current;
    if (!end || !cursor || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void loadMoreRef.current();
    }, { rootMargin: "400px" });
    watch.observe(end);
    return () => watch.disconnect();
  }, [cursor, items.length]);

  // A delete is hidden at once and sent after UNDO_TOAST_MS, so Restore can take it back before anything is written.
  const pending = useRef(new Map<string, { item: Transaction; index: number; timer: ReturnType<typeof setTimeout> }>());
  const [undo, setUndo] = useState<string | null>(null);
  const [undoError, setUndoError] = useState("");
  const closeUndo = useCallback(() => setUndo(null), []);

  const bring = useCallback((id: string) => {
    const entry = pending.current.get(id);
    if (!entry) return;
    pending.current.delete(id);
    setItems((now) => {
      const next = [...now];
      next.splice(Math.min(entry.index, next.length), 0, entry.item);
      return next;
    });
  }, []);

  const send = useCallback(async (id: string) => {
    const entry = pending.current.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    const result = await apiPost<boolean>(ENDPOINTS.transactions.remove, { id });
    if (result.ok) {
      pending.current.delete(id);
      return;
    }
    bring(id);
    setUndoError("The transaction could not be deleted and was put back. " + result.error);
  }, [bring]);

  useEffect(() => {
    const waiting = pending.current;
    return () => { for (const id of [...waiting.keys()]) void send(id); };
  }, [send]);

  async function remove(id: string): Promise<string> {
    const index = items.findIndex((item) => item.id === id);
    const item = items[index];
    if (!item) return "";
    setUndoError("");
    const timer = setTimeout(() => { void send(id); }, UNDO_TOAST_MS);
    pending.current.set(id, { item, index, timer });
    setItems((now) => now.filter((row) => row.id !== id));
    setUndo(id);
    return "";
  }

  function restore() {
    if (!undo) return;
    const entry = pending.current.get(undo);
    if (entry) clearTimeout(entry.timer);
    bring(undo);
    setUndo(null);
  }

  const totals = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const item of items) {
      if (item.inactive) continue;
      if (item.kind === "income") incoming += item.amount;
      else if (item.kind !== "transfer" && item.kind !== "own_payment") outgoing += item.amount;
    }
    return { incoming, outgoing };
  }, [items]);

  const set = (change: Partial<Filters>) => setFilters((now) => ({ ...now, ...change }));
  // One group for the whole page: the dashboard's cards and the tabs above the list set the same one. A picked category brings its own group.
  const shownGroup = pick?.kind || filters.kind;
  const chooseGroup = (kind: string) => {
    setPick(null);
    set({ kind });
  };
  // Picking the category that is already picked lets go of it.
  const choose = (next: Pick) => setPick((now) => (samePick(now, next) ? null : next));
  const summaryRows = useMemo(() => categoryRows(summary?.byCategory ?? []), [summary]);
  const preset = (from: string) => set({ from, to: "" });
  const chips: Array<[string, () => void]> = [];
  if (pick) chips.push([pick.none ? NOT_CATEGORISED : `Category: ${pick.category}`, () => setPick(null)]);
  if (filters.q) chips.push([`“${filters.q}”`, () => set({ q: "" })]);
  if (filters.accountId) chips.push([accounts.find((account) => account.id === filters.accountId)?.label ?? "Account", () => set({ accountId: "" })]);
  const rangeOn = ([from, to]: [string, string]) => filters.from === from && filters.to === to;
  const presetDates = (!filters.to && (filters.from === "" || filters.from === monthStart() || filters.from === daysAgo(30))) || DATE_PRESETS.some(([, range]) => rangeOn(range()));
  if (!presetDates) chips.push([`${filters.from ? formatDay(filters.from) : "…"} to ${filters.to ? formatDay(filters.to) : "now"}`, () => set({ from: "", to: "" })]);
  // How many of the folded filters are in use, for the badge on the Filters button.
  const differs = filtered && queryOf(filters, pick) !== queryOf({ ...NONE, from: monthStart() }, null);
  const advancedCount = (filters.accountId ? 1 : 0) + (presetDates ? 0 : 1);

  return (
    <Stack>
      <PageHead title="Transactions" sub="Every movement, newest first. Search, kind, account and dates narrow the list.">
        <Button look="primary" onClick={() => setAdding((now) => !now)} aria-expanded={adding} aria-controls="add-entry"><PlusIcon />Add entry</Button>
      </PageHead>
      <RefreshBar fetchedAt={meta.fetchedAt} stale={meta.stale} endpoint={ENDPOINTS.transactions.refresh} reload={reload} />
      <Panel title="Search and filter">
        {adding ? <AddEntry accounts={accounts} onSaved={reload} onClose={() => setAdding(false)} /> : null}
        <div className={styles.body}>
        <div className={`${styles.filters} ${filtersOpen ? styles.filtersOpen : ""}`}>
          <div className={styles.filterRow}>
            <div className={styles.searchRow}>
              <input className={`${form.input} ${styles.search}`} type="search" placeholder="Search description, category or account" aria-label="Search" autoComplete="off" maxLength={100} value={filters.q} onChange={(event) => set({ q: event.target.value })} />
              <button type="button" className={styles.filtersBtn} onClick={() => setFiltersOpen((now) => !now)} aria-expanded={filtersOpen}>
                Filters
                {advancedCount > 0 ? <span className={styles.filtersBadge}>{advancedCount}</span> : null}
              </button>
            </div>
            <select className={`${form.input} ${styles.adv}`} aria-label="Account" value={filters.accountId} onChange={(event) => set({ accountId: event.target.value })}>
              <option value="">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>{account.label}</option>
              ))}
            </select>
          </div>
          <div className={styles.dateRow}>
          <div className={styles.chips} role="group" aria-label="Dates">
            <button type="button" aria-pressed={!filters.from && !filters.to} className={`${styles.chip} ${!filters.from && !filters.to ? styles.chipOn : ""}`} onClick={() => set({ from: "", to: "" })}>All time</button>
            <button type="button" aria-pressed={filters.from === monthStart() && !filters.to} className={`${styles.chip} ${filters.from === monthStart() && !filters.to ? styles.chipOn : ""}`} onClick={() => preset(monthStart())}>This month</button>
            <button type="button" aria-pressed={filters.from === daysAgo(30) && !filters.to} className={`${styles.chip} ${filters.from === daysAgo(30) && !filters.to ? styles.chipOn : ""}`} onClick={() => preset(daysAgo(30))}>Last 30 days</button>
            {DATE_PRESETS.map(([label, range]) => (
              <button key={label} type="button" aria-pressed={rangeOn(range())} className={`${styles.chip} ${rangeOn(range()) ? styles.chipOn : ""}`} onClick={() => { const [from, to] = range(); set({ from, to }); }}>{label}</button>
            ))}
          </div>
          <div className={`${styles.dates} ${styles.adv}`}>
            <label className={styles.date}>
              <span>From</span>
              <input className={form.input} type="date" max={filters.to || undefined} value={filters.from} onChange={(event) => set({ from: event.target.value })} />
            </label>
            <label className={styles.date}>
              <span>To</span>
              <input className={form.input} type="date" min={filters.from || undefined} value={filters.to} onChange={(event) => set({ to: event.target.value })} />
            </label>
          </div>
          </div>
          {chips.length > 0 || differs ? (
            <div className={styles.chips}>
              {chips.map(([label, clear]) => (
                <button key={label} type="button" className={`${styles.chip} ${styles.chipOn}`} onClick={clear} aria-label={`Remove filter ${label}`}>{label} ×</button>
              ))}
              <button type="button" className={styles.link} onClick={() => { setFilters({ ...NONE, from: monthStart() }); setPick(null); }}>Reset filters</button>
            </div>
          ) : null}
          <div className={styles.exportRow}>
            <button type="button" className={styles.exportBtn} onClick={() => void exportCsv()} disabled={exporting !== null || (items.length === 0 && !loading)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v8M4.5 7 8 10.5 11.5 7M3 13.5h10" /></svg>
              {exporting !== null ? `Exporting… ${exporting} rows` : "Download as spreadsheet (CSV)"}
            </button>
            <span className={styles.srOnly} role="status">{exported}</span>
          </div>
        </div>

        <button type="button" className={styles.summaryBtn} onClick={() => setSummaryOpen((now) => !now)} aria-expanded={summaryOpen} aria-controls="transactions-summary">
          {summaryOpen ? "Hide dashboard" : "Show dashboard"}
        </button>
        <div id="transactions-summary" className={`${styles.summary} ${summaryOpen ? styles.summaryOpen : ""}`}>
          <TransactionsDashboard
            filters={dashFilters}
            tick={tick}
            group={pick?.kind || filters.kind}
            onGroup={chooseGroup}
            picked={pick}
            onData={setSummary}
            onChanged={() => { setPick(null); reload(); }}
            onPick={(category, kind, none) => {
              choose({ category, kind, none: !!none });
              // On a phone the dashboard folds away so the filtered list is what comes into view.
              setSummaryOpen(false);
              setTimeout(() => document.getElementById("transactions-list-top")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
            }}
          />
        </div>

        <div className={styles.kindTabs} role="tablist" aria-label="Group">
          {KIND_TABS.map(([value, label]) => {
            const on = shownGroup === value;
            return (
              <button key={value || "all"} type="button" role="tab" aria-selected={on} className={`${styles.chip} ${on ? styles.chipOn : ""}`} onClick={() => chooseGroup(value)}>
                {label}
              </button>
            );
          })}
        </div>
        {pick ? (
          <p className={styles.crumb} role="status">
            <span>Showing {GROUP_LABEL[pick.kind] ? `${GROUP_LABEL[pick.kind]} › ` : ""}<b>{pick.none ? NOT_CATEGORISED : pick.category}</b>{pick.none ? ". Tap “Add category” on a row to sort it." : ""}</span>
            <button type="button" className={styles.link} onClick={() => setPick(null)}>Show every category</button>
          </p>
        ) : null}

        {error ? <StateMessage kind="error" text={error} onRetry={reload} /> : null}
        {undoError ? <StateMessage kind="error" text={undoError} /> : null}
        {loading && items.length === 0 ? <StateMessage kind="loading" text="Loading transactions…" /> : null}
        {!loading && !error && items.length === 0 ? (
          shownGroup === "investment" && !pick ? (
            <div className={styles.emptyGroup}>
              <b>No investments in these dates.</b>
              <p>A payment counts as an investment when its category is in the Investments group. Move a category there once and its payments, old and new, are listed here.</p>
              <CategoryHints rows={summaryRows} empty onDone={() => reload()} />
            </div>
          ) : (
            <StateMessage kind="empty" text={pick?.none ? "Nothing left to sort here: every transaction has a category." : filtered ? "Nothing matches these filters." : "No transactions yet."} />
          )
        ) : null}
        {items.length > 0 ? (
          <>
            <p id="transactions-list-top" className={styles.totals} role="status">
              <span className={styles.figure}><small>Money in{cursor ? ` so far (first ${items.length})` : ""}</small><b className={styles.in}>{formatMoney(totals.incoming)}</b></span>
              <span className={styles.figure}><small>Money out{cursor ? ` so far (first ${items.length})` : ""}</small><b>{formatMoney(totals.outgoing)}</b></span>
              <small className={styles.count}>Showing {items.length}{cursor ? "+" : ""} (transfers and duplicates left out)</small>
            </p>
            <TransactionList items={items} cursor={cursor} openId={openId} onToggle={(id) => setOpenId((now) => (now === id ? null : id))} onDelete={remove} onSplit={reload} onChanged={reload} onCategory={(category, kind) => choose({ category, kind })} />
            {cursor ? (
              <div ref={sentinel} className={styles.more}>
                <button type="button" className={form.secondary} onClick={loadMore} disabled={more}>{more ? "Loading…" : "Load more"}</button>
              </div>
            ) : (
              <p className={styles.end} role="status">End of the list · {items.length} {items.length === 1 ? "transaction" : "transactions"}</p>
            )}
          </>
        ) : null}
        </div>
        <div className={styles.phoneOnly}><CategoryRules /></div>
      </Panel>
      {undo ? <UndoToast key={undo} text="Deleted. Undo for a few seconds." busy={false} onUndo={restore} onClose={closeUndo} /> : null}
    </Stack>
  );
}
