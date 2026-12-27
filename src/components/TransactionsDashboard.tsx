"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { TransactionSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import CategoryBoard, { type PickedCategory } from "./CategoryBoard";
import DashboardHeatmap from "./DashboardHeatmap";
import DashboardOverview from "./DashboardOverview";
import DashboardPhone from "./DashboardPhone";
import { Kpi, OUT_PARTS, whole } from "./DashboardShared";
import { ChevronIcon } from "./icons";
import StateMessage from "./StateMessage";
import styles from "./TransactionsDashboard.module.css";

// The filters of the Transactions page; the dashboard counts exactly the transactions they select.
export interface DashboardFilters {
  q: string;
  kind: string;
  accountId: string;
  from: string;
  to: string;
}

export type { PickedCategory };

// What the page gives the dashboard besides the filters: the group and category chosen, and what to call when either changes or a category was changed.
interface Shared {
  group: string;
  onGroup: (kind: string) => void;
  picked?: PickedCategory | null;
  onPick?: (category: string, kind: string, none?: boolean) => void;
  onChanged?: () => void;
  // The summary as soon as it is read (null while there is none), for the list below.
  onData?: (data: TransactionSummary | null) => void;
}

const DESKTOP = "(min-width: 800px)";
const SEARCH_WAIT = 300;

type View = "overview" | "table" | "heatmap";
const VIEWS: Array<{ key: View; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "table", label: "Categories" },
  { key: "heatmap", label: "Heatmap" },
];

// The period the filters cover, in words, for the phone's big number.
function periodOf(filters: DashboardFilters): string {
  const iso = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const now = new Date();
  if (!filters.from && !filters.to) return "all time";
  if (!filters.to && filters.from === `${iso(now).slice(0, 8)}01`) return "this month";
  if (!filters.to && filters.from === iso(new Date(now.getTime() - 30 * 86400000))) return "last 30 days";
  return "for these dates";
}

// Loads the summary for the filters (the search waits a moment after the last key, like the list) and again whenever the page reloads its list (tick).
// A wide screen gets four number tiles and a choice of three views; a narrow one gets the phone layout.
function Body({ filters, tick, wide, group, onGroup, picked, onPick, onChanged, onData }: { filters: DashboardFilters; tick: number; wide: boolean } & Shared) {
  const body = useMemo(
    () => ({ q: filters.q.trim() || undefined, kind: filters.kind || undefined, accountId: filters.accountId || undefined, from: filters.from || undefined, to: filters.to || undefined }),
    [filters],
  );
  const [asked, setAsked] = useState(body);
  const [view, setView] = useState<View>("overview");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(body), filters.q ? SEARCH_WAIT : 0);
    return () => clearTimeout(timer);
  }, [body, filters.q]);

  const { data, loading, error, reload } = useApi<TransactionSummary>(ENDPOINTS.transactions.summary, asked);
  // Reload only when the page's tick really changed, never on mount (a second mount in dev would otherwise ask again).
  const seenTick = useRef(tick);
  useEffect(() => {
    if (seenTick.current === tick) return;
    seenTick.current = tick;
    reload();
  }, [tick, reload]);
  useEffect(() => {
    onData?.(data ?? null);
  }, [data, onData]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading the dashboard…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The dashboard could not be loaded."} onRetry={reload} />;
  if (data.count === 0) return <StateMessage kind="empty" text="No transactions match these filters." />;

  const note = <p className={styles.note}>The figures follow the search, account and dates above, and cover every group. Transfers, duplicates and dismissed entries are left out. Money out includes investments and loan payments.</p>;
  if (!wide) {
    return (
      <div className={`${styles.bodyPhone} ${loading ? styles.busy : ""}`} aria-busy={loading}>
        <DashboardPhone data={data} period={periodOf(filters)} group={group} onPick={onPick} onChanged={onChanged} />
      </div>
    );
  }

  const kinds = data.byKind ?? [];
  const outParts = OUT_PARTS.map(([kind, word]) => ({ amount: kinds.find((item) => item.kind === kind)?.outgoing ?? 0, word })).filter((part) => part.amount > 0);
  return (
    <div className={`${styles.body} ${loading ? styles.busy : ""}`} aria-busy={loading}>
      <div className={styles.kpis}>
        <Kpi label="Money in" value={formatMoney(data.incoming)} tone="in" sub="Income received" />
        <Kpi label="Money out" value={formatMoney(data.outgoing)} tone="out" sub={outParts.length > 1 ? outParts.map((part) => `${whole(part.amount)} ${part.word}`).join(" · ") : "Everything paid out"} />
        <Kpi label="Net" value={`${data.net >= 0 ? "+" : "−"}${formatMoney(Math.abs(data.net))}`} tone={data.net >= 0 ? "in" : "danger"} sub="Money in minus money out" />
        <Kpi label="Transactions" value={String(data.count)} sub="Counted here" />
      </div>
      <div className={styles.tabs} role="tablist" aria-label="Dashboard view">
        {VIEWS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={view === item.key} className={`${styles.tab} ${view === item.key ? styles.tabOn : ""}`} onClick={() => setView(item.key)}>
            {item.label}
          </button>
        ))}
      </div>
      {view === "overview" ? <DashboardOverview data={data} onPick={onPick} onGroup={(kind) => { onGroup(kind); setView("table"); }} /> : null}
      {view === "table" ? <CategoryBoard data={data} group={group} onGroup={onGroup} picked={picked} onPick={onPick} onChanged={onChanged} /> : null}
      {view === "heatmap" ? <DashboardHeatmap data={data} /> : null}
      {note}
    </div>
  );
}

// The dashboard of the Transactions page. Open on a wide screen and folded on a phone; a folded dashboard loads nothing.
export default function TransactionsDashboard({ filters, tick, ...shared }: { filters: DashboardFilters; tick: number } & Shared) {
  const [open, setOpen] = useState(false);
  // Unknown until the browser has said how wide it is, so a phone never flashes the wide layout.
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    setWide(query.matches);
    setOpen(query.matches);
    const change = (event: MediaQueryListEvent) => setWide(event.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  if (wide === null) return null;
  // A phone: the summary is the top of the screen, always open, with no fold.
  if (!wide) {
    return (
      <section className={styles.phoneSummary} aria-label="Summary">
        <Body filters={filters} tick={tick} wide={false} {...shared} />
      </section>
    );
  }
  return (
    <section className={styles.dashboard} aria-label="Dashboard">
      <button type="button" className={styles.head} aria-expanded={open} aria-controls="transactions-dashboard" onClick={() => setOpen((now) => !now)}>
        <span>Dashboard</span>
        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
      </button>
      <div id="transactions-dashboard" hidden={!open}>
        {open ? <Body filters={filters} tick={tick} wide {...shared} /> : null}
      </div>
    </section>
  );
}
