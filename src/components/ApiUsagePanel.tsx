"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { ApiUsage, ApiUsageRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { ChevronIcon, HomeIcon, LinkIcon, PulseIcon, RefreshIcon, ServerIcon } from "./icons";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./ApiUsagePanel.module.css";

const DAY_CHOICES = [1, 7, 30] as const;
const ALL_USERS = "";
const ME = "me";
const number = (value: number) => value.toLocaleString("en-IN");

// api: our own APIs (2xx, 4xx and 5xx). outside: third-party calls (worked or failed). job: scheduled jobs (runs).
type TableKind = "api" | "outside" | "job";
type SectionKey = "internal" | "external" | "jobs";
type LayerKey = "all" | "bff" | "bss";
type SortKey = "used" | "errors" | "slow" | "name";
// A row, tagged with the layer that counted it when the list joins the BFF and the BSS.
// An outside service is one row; parts are its kinds of call (login, holdings, …).
type UsageRow = ApiUsageRow & { layer?: "BFF" | "BSS"; parts?: ApiUsageRow[] };

const LAYERS: Array<{ key: LayerKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "bff", label: "BFF" },
  { key: "bss", label: "BSS" },
];

interface Section {
  key: SectionKey;
  tab: string;
  title: string;
  hint: string;
  kind: TableKind;
  rows: UsageRow[];
  noun: string;
  example: string;
  empty: string;
}

// One card of the list: the BFF, the BSS, the outside services or the jobs.
interface Group {
  key: string;
  label: string;
  note: string;
  icon: ReactNode;
  rows: UsageRow[];
}

const LABELS: Record<TableKind, { calls: string; worked: string; failed: string; unit: string }> = {
  api: { calls: "Calls", worked: "Answered 2xx", failed: "Failed 5xx", unit: "APIs" },
  outside: { calls: "Calls", worked: "Worked", failed: "Failed", unit: "services" },
  job: { calls: "Runs", worked: "Worked", failed: "Failed", unit: "jobs" },
};

const SORTS: Record<SortKey, { label: string; compare: (a: UsageRow, b: UsageRow) => number }> = {
  used: { label: "Most used", compare: (a, b) => b.calls - a.calls },
  errors: { label: "Most errors", compare: (a, b) => errorsOf(b) - errorsOf(a) },
  slow: { label: "Slowest", compare: (a, b) => b.averageMs - a.averageMs },
  name: { label: "Name A to Z", compare: (a, b) => a.name.localeCompare(b.name) },
};

function errorsOf(row: UsageRow) {
  return row.clientErrors + row.failures;
}

function summarise(rows: UsageRow[]) {
  const calls = rows.reduce((sum, row) => sum + row.calls, 0);
  const worked = rows.reduce((sum, row) => sum + row.success, 0);
  const errors = rows.reduce((sum, row) => sum + errorsOf(row), 0);
  const time = rows.reduce((sum, row) => sum + row.averageMs * row.calls, 0);
  return { calls, errors, average: calls > 0 ? Math.round(time / calls) : 0, rate: calls > 0 ? (worked / calls) * 100 : null };
}

// The counts name an outside call "<service> <kind of call>" and add " (job <name>)" when a job made it. One row per service: the text before the first space.
function groupByService(rows: ApiUsageRow[]): UsageRow[] {
  const byService = new Map<string, ApiUsageRow[]>();
  rows.forEach((row) => {
    const cut = row.name.indexOf(" ");
    const service = cut > 0 ? row.name.slice(0, cut) : row.name;
    byService.set(service, [...(byService.get(service) ?? []), { ...row, name: cut > 0 ? row.name.slice(cut + 1) : "calls" }]);
  });
  return Array.from(byService, ([name, parts]): UsageRow => {
    const sum = summarise(parts);
    return {
      name,
      calls: sum.calls,
      success: parts.reduce((count, part) => count + part.success, 0),
      clientErrors: parts.reduce((count, part) => count + part.clientErrors, 0),
      failures: parts.reduce((count, part) => count + part.failures, 0),
      averageMs: sum.average,
      parts: [...parts].sort((a, b) => b.calls - a.calls),
    };
  });
}

const sharePercent = (calls: number, total: number) => (total > 0 ? (calls / total) * 100 : 0);
const shareText = (percent: number) => (percent > 0 && percent < 1 ? "<1 %" : `${Math.round(percent)} %`);
const errorText = (errors: number) => (errors > 0 ? `${number(errors)} ${errors === 1 ? "error" : "errors"}` : "No errors");
const errorTone = (row: { clientErrors: number; failures: number }) => (row.failures > 0 ? styles.down : row.clientErrors > 0 ? styles.warn : styles.up);

// One API, outside call or job inside its card: name, share and average on the left, the count and the errors on the right; tapping opens the split.
function Row({ row, total, kind }: { row: UsageRow; total: number; kind: TableKind }) {
  const labels = LABELS[kind];
  const percent = sharePercent(row.calls, total);
  const split: Array<[string, string, string | undefined]> = [
    [labels.worked, number(row.success), undefined],
    ...(kind === "api" ? [["Client errors 4xx", number(row.clientErrors), row.clientErrors > 0 ? styles.warn : undefined] as [string, string, string | undefined]] : []),
    [labels.failed, number(row.failures), row.failures > 0 ? styles.down : undefined],
    ["Average time", `${number(row.averageMs)} ms`, undefined],
    [`Share of ${labels.calls.toLowerCase()}`, shareText(percent), undefined],
    ...(row.parts ?? []).map((part): [string, string, string | undefined] => [part.name, `${number(part.calls)} · ${errorText(errorsOf(part)).toLowerCase()}`, errorsOf(part) > 0 ? styles.down : undefined]),
  ];
  return (
    <details className={styles.holding}>
      <summary className={styles.holdingSummary}>
        <span className={styles.rowMain}>
          <b>{row.name}</b>
          <small>
            {shareText(percent)} · avg {number(row.averageMs)} ms
          </small>
          <span className={styles.bar} aria-hidden="true">
            <span className={styles.barFill} style={{ width: `${Math.max(percent, 2)}%` }} />
          </span>
        </span>
        <span className={styles.rowAmount}>
          <b>{number(row.calls)}</b>
          <small className={errorTone(row)}>{errorText(errorsOf(row))}</small>
        </span>
      </summary>
      <dl className={styles.meta}>
        {split.map(([label, value, tone]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={tone}>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function GroupCard({ group, kind, total, open }: { group: Group; kind: TableKind; total: number; open: boolean }) {
  const sum = summarise(group.rows);
  const labels = LABELS[kind];
  const failures = group.rows.reduce((count, row) => count + row.failures, 0);
  return (
    <details className={styles.group} open={open}>
      <summary className={styles.groupSummary}>
        <span className={styles.avatar} aria-hidden="true">
          {group.icon}
        </span>
        <span className={styles.rowMain}>
          <b>{group.label}</b>
          <small>
            {group.rows.length} {labels.unit} · {group.note}
          </small>
        </span>
        <span className={styles.rowAmount}>
          <b>{number(sum.calls)}</b>
          <small className={errorTone({ failures, clientErrors: sum.errors - failures })}>{errorText(sum.errors)}</small>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronIcon />
        </span>
      </summary>
      <div className={styles.holdings}>
        {group.rows.map((row) => (
          <Row key={`${row.layer ?? ""}|${row.name}`} row={row} total={total} kind={kind} />
        ))}
      </div>
    </details>
  );
}

// How often our own APIs (BFF and BSS joined, with a layer filter), the third-party services we call and the scheduled jobs were used. Laid out like the
// Investments screen: a refresh line, a summary card, then cards that open to their rows. Search, errors-only and sort run in the browser. Counts not saved
// yet are included. A user choice (all users, me, or one user) narrows the counts on the server. Counts and who made them only: no request data.
export default function ApiUsagePanel() {
  const [days, setDays] = useState<number>(7);
  const [who, setWho] = useState<string>(ALL_USERS);
  const [view, setView] = useState<SectionKey>("internal");
  const [layer, setLayer] = useState<LayerKey>("all");
  const [text, setText] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("used");
  const { data, loading, error, reload } = useApi<ApiUsage>(ENDPOINTS.admin.apiUsageList, { days, userId: who });

  const sections = useMemo<Section[]>(
    () => [
      {
        key: "internal",
        tab: "Internal",
        title: "Internal: BFF and BSS",
        hint: "The BFF is what the website calls; the BSS is what the BFF calls, so one website call usually shows in both.",
        kind: "api",
        rows: [...(data?.bff ?? []).map((row): UsageRow => ({ ...row, layer: "BFF" })), ...(data?.bss ?? []).map((row): UsageRow => ({ ...row, layer: "BSS" }))],
        noun: "APIs",
        example: "accounts",
        empty: "No internal calls counted in this period.",
      },
      {
        key: "external",
        tab: "External",
        title: "External: third-party services",
        hint: "One record per service; open it to see each kind of call. A call made by a job ends with the job's name.",
        kind: "outside",
        rows: groupByService(data?.external ?? []),
        noun: "services",
        example: "angel",
        empty: "No outside calls counted in this period.",
      },
      { key: "jobs", tab: "Jobs", title: "Jobs: scheduled runs", hint: "One row per job; calls are runs.", kind: "job", rows: data?.jobs ?? [], noun: "jobs", example: "broker", empty: "No job runs counted in this period." },
    ],
    [data],
  );

  const section = sections.find((item) => item.key === view) ?? sections[0];
  const scoped = useMemo(() => (section.key === "internal" && layer !== "all" ? section.rows.filter((row) => row.layer?.toLowerCase() === layer) : section.rows), [section, layer]);
  const total = useMemo(() => scoped.reduce((sum, row) => sum + row.calls, 0), [scoped]);
  const needle = text.trim().toLowerCase();
  const shown = useMemo(() => {
    const matching = scoped.filter((row) => (needle === "" || row.name.toLowerCase().includes(needle) || (row.parts ?? []).some((part) => part.name.toLowerCase().includes(needle))) && (!errorsOnly || errorsOf(row) > 0));
    return [...matching].sort((a, b) => SORTS[sort].compare(a, b) || a.name.localeCompare(b.name));
  }, [scoped, needle, errorsOnly, sort]);
  const totals = useMemo(() => summarise(shown), [shown]);
  const withErrors = scoped.filter((row) => errorsOf(row) > 0).length;
  const filtered = needle !== "" || errorsOnly;
  const labels = LABELS[section.kind];

  // The cards, biggest first: the BFF and the BSS for the internal list, one card for the outside services and one for the jobs.
  const groups = useMemo<Group[]>(() => {
    const make = (key: string, label: string, note: string, icon: ReactNode, rows: UsageRow[]): Group => ({ key, label, note, icon, rows });
    const list =
      section.key === "internal"
        ? [
            make("bff", "BFF", "what the website calls", <HomeIcon />, shown.filter((row) => row.layer === "BFF")),
            make("bss", "BSS", "what the BFF calls", <ServerIcon />, shown.filter((row) => row.layer === "BSS")),
          ]
        : section.key === "external"
          ? [make("external", "Third-party services", "calls we make to outside APIs", <LinkIcon />, shown)]
          : [make("jobs", "Scheduled jobs", "runs of our own jobs", <PulseIcon />, shown)];
    return list.filter((group) => group.rows.length > 0).sort((a, b) => summarise(b.rows).calls - summarise(a.rows).calls);
  }, [section, shown]);

  const clear = () => {
    setText("");
    setErrorsOnly(false);
  };

  return (
    <Stack>
      <div className={styles.toolbar}>
        <div className={styles.chips} role="group" aria-label="Period">
          {DAY_CHOICES.map((choice) => (
            <button key={choice} type="button" className={`${styles.chip} ${days === choice ? styles.chipOn : ""}`} aria-pressed={days === choice} onClick={() => setDays(choice)}>
              {choice === 1 ? "Today" : `${choice} days`}
            </button>
          ))}
        </div>
        <Link href={ROUTES.connectionHealth} className={styles.crossLink}>See connection health</Link>
        <button type="button" className={styles.refresh} onClick={reload} disabled={loading}>
          <RefreshIcon />
          {loading && data ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {loading && !data ? <StateMessage kind="loading" text="Loading API usage…" /> : null}
      {error ? <StateMessage kind="error" text={error} onRetry={reload} /> : null}

      {data ? (
        <>
          <div className={styles.tabs} role="group" aria-label="What to show">
            {sections.map((item) => (
              <button key={item.key} type="button" className={`${styles.tab} ${view === item.key ? styles.tabOn : ""}`} aria-pressed={view === item.key} onClick={() => setView(item.key)}>
                <span>{item.tab}</span>
                <small>{number(item.rows.reduce((sum, row) => sum + row.calls, 0))}</small>
              </button>
            ))}
          </div>

          <section className={styles.hero} aria-label={section.title}>
            <div>
              <p className={styles.eyebrow}>{section.title}</p>
              <p className={styles.totalNumber}>{number(totals.calls)}</p>
              <p className={styles.sub}>
                {labels.calls.toLowerCase()} · {data.savedAt ? `saved ${formatStamp(data.savedAt)}` : "not saved yet"}
              </p>
            </div>
            <dl className={styles.kpis}>
              <div>
                <dt>Success rate</dt>
                <dd className={totals.rate !== null && totals.rate >= 99 ? styles.up : undefined}>{totals.rate === null ? "–" : `${totals.rate.toFixed(totals.rate === 100 ? 0 : 1)} %`}</dd>
              </div>
              <div>
                <dt>Errors</dt>
                <dd className={totals.errors > 0 ? styles.down : styles.up}>{number(totals.errors)}</dd>
              </div>
              <div>
                <dt>Average time</dt>
                <dd>{number(totals.average)} ms</dd>
              </div>
            </dl>
          </section>

          <Panel
            page
            title="API usage"
            hint={`${section.hint} Tap a card to open it, and a row for its split.`}
          >
            <div className={styles.controls}>
              {section.rows.length > 0 || who !== ALL_USERS ? (
                <>
                  <div className={styles.filters}>
                    <label className={styles.search}>
                      <span className={styles.srOnly}>Search {section.noun}</span>
                      <input
                        className={styles.input}
                        type="search"
                        aria-label={`Search ${section.noun}`}
                        placeholder={`Search ${section.noun}, for example ${section.example}`}
                        autoComplete="off"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                      />
                    </label>
                    <div className={styles.chips} role="group" aria-label="Whose calls">
                      <button type="button" className={`${styles.chip} ${who === ALL_USERS ? styles.chipOn : ""}`} aria-pressed={who === ALL_USERS} onClick={() => setWho(ALL_USERS)}>
                        All
                      </button>
                      <button type="button" className={`${styles.chip} ${who !== ALL_USERS ? styles.chipOn : ""}`} aria-pressed={who !== ALL_USERS} onClick={() => setWho((now) => (now === ALL_USERS ? ME : now))}>
                        User
                      </button>
                    </div>
                    {who !== ALL_USERS ? (
                      <label className={styles.pick}>
                        <span className={styles.srOnly}>Choose a user</span>
                        <select className={styles.select} aria-label="Choose a user" value={who} onChange={(event) => setWho(event.target.value)}>
                          <option value={ME}>Me{data.users?.find((user) => user.me)?.email ? ` (${data.users.find((user) => user.me)?.email})` : ""}</option>
                          {(data.users ?? [])
                            .filter((user) => !user.me)
                            .map((user) => (
                              <option key={user.userId} value={user.userId}>
                                {user.email || `User ${user.userId.slice(0, 8)}`} ({number(user.calls)})
                              </option>
                            ))}
                        </select>
                      </label>
                    ) : null}
                    <label className={styles.pick}>
                      <span className={styles.srOnly}>Sort by</span>
                      <select className={styles.select} aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                        {(Object.keys(SORTS) as SortKey[]).map((key) => (
                          <option key={key} value={key}>
                            {SORTS[key].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className={styles.chips}>
                    {section.key === "internal"
                      ? LAYERS.map((item) => (
                          <button key={item.key} type="button" className={`${styles.chip} ${layer === item.key ? styles.chipOn : ""}`} aria-pressed={layer === item.key} onClick={() => setLayer(item.key)}>
                            {item.label}
                          </button>
                        ))
                      : null}
                    <button type="button" className={`${styles.chip} ${errorsOnly ? styles.chipOn : ""}`} aria-pressed={errorsOnly} onClick={() => setErrorsOnly((now) => !now)}>
                      Only with errors{withErrors > 0 ? ` (${withErrors})` : ""}
                    </button>
                    {filtered ? (
                      <button type="button" className={styles.clear} onClick={clear}>
                        Clear filters
                      </button>
                    ) : null}
                    <span className={styles.count} role="status">
                      Showing {number(shown.length)} of {number(scoped.length)}
                    </span>
                  </div>
                </>
              ) : null}
            </div>

            {section.rows.length === 0 ? (
              <StateMessage kind="empty" text={section.empty} />
            ) : groups.length === 0 ? (
              <StateMessage kind="empty" text={errorsOnly && needle === "" ? "Nothing here had errors in this period." : "Nothing matches these filters."} />
            ) : (
              <div className={styles.groups}>
                {groups.map((group, index) => (
                  <GroupCard key={`${section.key}-${group.key}-${filtered ? "f" : "a"}`} group={group} kind={section.kind} total={total} open={index === 0 || filtered} />
                ))}
              </div>
            )}

            {who !== ALL_USERS ? <p className={styles.note}>Only this user&apos;s calls are counted. Scheduled jobs and sign-in have no user, so they show under All.</p> : null}
            <p className={styles.note}>
              Counts from this server only. If Redis was off or restarted, up to the last 5 minutes of counts may be missing. Errors are 4xx and 5xx answers, or failed outside
              calls and job runs.
            </p>
          </Panel>
        </>
      ) : null}
    </Stack>
  );
}
