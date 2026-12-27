"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { apiGet, apiPost } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { ApiUsage, ConnectionsOverview, HealthReport, Provider, UserAccess } from "@/lib/types";
import { countsByService, healthOf, usageKey } from "@/lib/connectionHealth";
import { useApi } from "@/lib/useApi";

import styles from "./ConnectionHealth.module.css";
import ConnectionHealthPhone from "./ConnectionHealthPhone";
import HealthStatus from "./HealthStatus";
import { PulseIcon } from "./icons";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import PageHead from "./PageHead";

const DAY_CHOICES = [1, 7, 30] as const;
const ALL_USERS = "";
const ME = "me";
const number = (value: number) => value.toLocaleString("en-IN");
const dash = <span className={styles.none}>—</span>;
const FIX_PROVIDERS = `${ROUTES.myConnections}?tab=common`;
const FIX_ENVIRONMENT = `${ROUTES.settings}/environment`;
const API_USAGE = `${ROUTES.settings}/api-usage`;

function Tile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "up" | "down" | "warn" }) {
  return (
    <div className={`${styles.tile} ${tone === "up" ? styles.tileUp : tone === "down" ? styles.tileDown : tone === "warn" ? styles.tileWarn : ""}`}>
      <small>{label}</small>
      <b>{value}</b>
      {note ? <span>{note}</span> : null}
    </div>
  );
}

// Admin: how every connection is doing right now: system health, each service's on/off, key and last test, and how many calls it has had in the period (and how many failed).
export default function ConnectionHealth() {
  const [days, setDays] = useState<number>(7);
  // All users, or one chosen user ("me" until another is picked): the call counts and the user connections are narrowed to that user.
  const [who, setWho] = useState<string>(ALL_USERS);
  const [testing, setTesting] = useState<string>("");
  const [tested, setTested] = useState<Record<string, "ok" | "failed">>({});
  const overview = useApi<ConnectionsOverview>(ENDPOINTS.connections.overview, {});
  const accounts = useApi<UserAccess[]>(ENDPOINTS.admin.usersList, {});
  const usage = useApi<ApiUsage>(ENDPOINTS.admin.apiUsageList, { days, userId: who });
  const [system, setSystem] = useState<{ report: HealthReport | null; error: string; at: string; busy: boolean }>({ report: null, error: "", at: "", busy: true });

  const checkSystem = useCallback(async () => {
    setSystem((now) => ({ ...now, busy: true, error: "" }));
    const result = await apiGet<HealthReport>(ENDPOINTS.health);
    setSystem({ report: result.ok ? result.data : null, error: result.ok ? "" : result.error, at: new Date().toLocaleTimeString(), busy: false });
  }, []);

  useEffect(() => {
    // Runs once when the screen opens: the status is read from the server, then kept in state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void checkSystem();
  }, [checkSystem]);

  // Tests the service the way Connections > Common does (one call to it); the result is kept on the service, so the health badge follows it.
  async function test(provider: string) {
    setTesting(provider);
    const result = await apiPost<Provider>(ENDPOINTS.admin.providersTest, { provider });
    setTesting("");
    setTested((now) => ({ ...now, [provider]: result.ok && result.data?.status === "ok" ? "ok" : "failed" }));
    overview.reload();
  }

  // The last time each service was checked or fetched: the newest of its own last test and its users' last checks.
  const lastSync = useMemo(() => {
    const newest = new Map<string, string>();
    const consider = (provider: string, stamp: string | null) => {
      if (stamp && (!newest.has(provider) || Date.parse(stamp) > Date.parse(newest.get(provider) as string))) newest.set(provider, stamp);
    };
    (overview.data?.main ?? []).forEach((row) => consider(row.provider, row.checkedAt));
    (overview.data?.user ?? []).forEach((row) => consider(row.provider, row.checkedAt));
    return newest;
  }, [overview.data]);

  const byService = useMemo(() => countsByService(usage.data?.external ?? []), [usage.data]);
  const main = overview.data?.main ?? [];
  const rows = useMemo(() => main.map((row) => ({ row, counts: byService.get(usageKey(row.provider)), health: healthOf(row, byService.get(usageKey(row.provider))) })), [main, byService]);
  const totals = useMemo(() => Array.from(byService.values()).reduce((sum, item) => ({ calls: sum.calls + item.calls, errors: sum.errors + item.errors }), { calls: 0, errors: 0 }), [byService]);
  const failing = rows.filter((item) => item.health === "failing").length;
  const healthy = rows.filter((item) => item.health === "healthy").length;
  const active = rows.filter((item) => item.health !== "off").length;
  // Every user account (the admin sees all of them), with their calls in the period when they have any; the caller is "Me".
  const counted = usage.data?.users ?? [];
  const people = (accounts.data ?? []).map((account) => {
    const seen = counted.find((person) => person.userId === account.id);
    return { userId: account.id, email: account.email, calls: seen?.calls ?? 0, me: seen?.me ?? false };
  });
  const me = counted.find((person) => person.me);
  const chosen = who === ME ? me : people.find((person) => person.userId === who);
  const users = (overview.data?.user ?? []).filter((row) => who === ALL_USERS || !chosen?.email || row.userEmail === chosen.email);
  const scopeText = who === ALL_USERS ? "all users" : chosen?.email || "this user";
  const report = system.report && system.report.configured ? system.report : null;
  const level = (value: string | null | undefined) => (!report || !report.reachable || !value || value === "UNKNOWN" ? "unknown" : value === "UP" ? "up" : "down");
  const parts: { label: string; tone: string }[] = report
    ? [
        { label: "BFF", tone: level(report.status) },
        { label: "BSS", tone: level(report.bss) },
        { label: "Database", tone: level(report.db) },
        { label: "Redis", tone: level(report.redis) },
      ]
    : [];

  const filterControls = (
          <span className={styles.filters}>
            <span className={styles.chips} role="group" aria-label="Whose calls">
              <button type="button" className={`${styles.chip} ${who === ALL_USERS ? styles.chipOn : ""}`} aria-pressed={who === ALL_USERS} onClick={() => setWho(ALL_USERS)}>All</button>
              <button type="button" className={`${styles.chip} ${who !== ALL_USERS ? styles.chipOn : ""}`} aria-pressed={who !== ALL_USERS} onClick={() => setWho((now) => (now === ALL_USERS ? ME : now))}>User</button>
            </span>
            {who !== ALL_USERS ? (
              <label className={styles.pick}>
                <span className={styles.srOnly}>Choose a user</span>
                <select className={styles.select} aria-label="Choose a user" value={who} onChange={(event) => setWho(event.target.value)}>
                  <option value={ME}>Me{me?.email ? ` (${me.email})` : ""}</option>
                  {people
                    .filter((person) => !person.me)
                    .sort((a, b) => a.email.localeCompare(b.email))
                    .map((person) => (
                      <option key={person.userId} value={person.userId}>
                        {person.email || `User ${person.userId.slice(0, 8)}`} ({number(person.calls)})
                      </option>
                    ))}
                </select>
              </label>
            ) : null}
          <span className={styles.chips} role="group" aria-label="Period">
            {DAY_CHOICES.map((choice) => (
              <button key={choice} type="button" className={`${styles.chip} ${days === choice ? styles.chipOn : ""}`} aria-pressed={days === choice} onClick={() => setDays(choice)}>
                {choice === 1 ? "24 h" : `${choice} days`}
              </button>
            ))}
          </span>
          </span>
  );

  return (
    <Stack>
      <PageHead title="Connection health" sub="Whether each service and part of the system is working." />
      <div className={styles.phoneOnly}>
        <ConnectionHealthPhone
          rows={rows}
          usageReady={usage.data !== null}
          lastSync={lastSync}
          tested={tested}
          testing={testing}
          onTest={test}
          system={{ parts, at: system.at, busy: system.busy, error: system.error, onCheck: checkSystem }}
          totals={totals}
          period={days === 1 ? "24 hours" : `${days} days`}
          scopeText={scopeText}
          filters={filterControls}
          users={users}
          usersEmptyText={who === ALL_USERS ? "No user has connected a service yet." : "This user has no connection of their own."}
        />
      </div>
      <div className={styles.wideOnly}>
    <Stack>
      <p className={styles.cross}>Looking for the call counts behind these? <Link href={API_USAGE}>Open API usage</Link></p>
      <Panel
        title="System"
        hint="The BFF asks the BSS, the database and Redis."
        aside={<button type="button" className={styles.refresh} onClick={checkSystem} disabled={system.busy}>{system.busy ? "Checking…" : "Check again"}</button>}
      >
        {system.error ? <p className={styles.error} role="status">{system.error}</p> : null}
        {parts.length > 0 ? (
          <div className={styles.tiles}>
            {parts.map((part) => (
              <Tile key={part.label} label={part.label} value={part.tone === "up" ? "Up" : part.tone === "down" ? "Down" : "Not reported"} tone={part.tone === "up" ? "up" : part.tone === "down" ? "down" : "warn"} />
            ))}
          </div>
        ) : null}
        {parts.some((part) => part.tone === "down") ? <Link href={FIX_ENVIRONMENT} className={styles.fix}>Fix in Environment config</Link> : null}
        {system.at ? <p className={styles.note}>Checked at {system.at}.</p> : null}
      </Panel>

      <Panel
        title="Connections"
        hint="Each service: its health, the API calls made to it in the period, when it was last checked, and a Test button."
        aside={filterControls}
      >
        {overview.loading && !overview.data ? <StateMessage kind="loading" text="Loading connections…" /> : null}
        {!overview.loading && overview.error && !overview.data ? <StateMessage kind="error" text={overview.error} onRetry={overview.reload} /> : null}
        {overview.data ? (
          <>
            <div className={styles.tiles}>
              <Tile label="Connections on" value={`${active} of ${rows.length}`} note={`${healthy} healthy`} tone={failing > 0 ? "down" : healthy === active && active > 0 ? "up" : undefined} />
              <Tile label="Failing" value={String(failing)} tone={failing > 0 ? "down" : "up"} />
              <Tile label="API calls" value={usage.data ? number(totals.calls) : "…"} note={`${days === 1 ? "last 24 hours" : `last ${days} days`}, ${scopeText}`} />
              <Tile label="Call errors" value={usage.data ? number(totals.errors) : "…"} tone={totals.errors > 0 ? "warn" : "up"} />
            </div>
            {usage.error ? <p className={styles.error} role="status">The call counts could not be loaded: {usage.error}</p> : null}
            <div className={styles.wrap} tabIndex={0} role="region" aria-label="Connections">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.first}>Service</th>
                    <th scope="col">Health</th>
                    <th scope="col">Scope</th>
                    <th scope="col" className={styles.right}>Calls</th>
                    <th scope="col" className={styles.right}>Errors</th>
                    <th scope="col" className={styles.right}>Avg</th>
                    <th scope="col" className={styles.right}>Last sync</th>
                    <th scope="col" className={styles.right}>Test</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ row, counts, health }) => (
                    <tr key={row.provider}>
                      <th scope="row" className={styles.first}>
                        <span className={styles.service}>
                          <b>{row.label}</b>
                          <small>{row.provider}</small>
                        </span>
                      </th>
                      <td><HealthStatus health={health} /></td>
                      <td><span className={styles.badge}>{row.scope === "user" ? "Per user" : "Shared"}</span></td>
                      <td className={styles.right}>{usage.data ? (counts ? number(counts.calls) : "0") : "…"}</td>
                      <td className={`${styles.right} ${counts && counts.errors > 0 ? styles.errorText : ""}`}>{usage.data ? (counts ? number(counts.errors) : "0") : "…"}</td>
                      <td className={styles.right}>{counts && counts.calls > 0 ? `${number(counts.averageMs)} ms` : dash}</td>
                      <td className={styles.right}>{lastSync.get(row.provider) ? formatStamp(lastSync.get(row.provider)) : dash}</td>
                      <td className={styles.right}>
                        <span className={styles.test}>
                          {tested[row.provider] ? <span className={`${styles.badge} ${tested[row.provider] === "ok" ? styles.up : styles.down}`}>{tested[row.provider]}</span> : null}
                          <button type="button" className={styles.testButton} onClick={() => test(row.provider)} disabled={testing !== ""} aria-label={`Test ${row.label}`}>
                            <PulseIcon /> {testing === row.provider ? "Testing…" : "Test"}
                          </button>
                          {health === "failing" || health === "degraded" ? <Link href={FIX_PROVIDERS} className={styles.fix} aria-label={`Fix ${row.label}`}>Fix</Link> : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </Panel>

      <Panel title="User connections" hint="Each user's own connections (Gmail mailbox, Angel One) and the result of their last check.">
        {overview.data && users.length === 0 ? <StateMessage kind="empty" text={who === ALL_USERS ? "No user has connected a service yet." : "This user has no connection of their own."} /> : null}
        {users.length > 0 ? (
          <div className={styles.wrap} tabIndex={0} role="region" aria-label="User connections">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col" className={styles.first}>User</th>
                  <th scope="col">Service</th>
                  <th scope="col">Status</th>
                  <th scope="col" className={styles.right}>Last checked</th>
                </tr>
              </thead>
              <tbody>
                {users.map((row, index) => (
                  <tr key={`${row.userEmail ?? ""}|${row.provider}|${index}`}>
                    <th scope="row" className={styles.first}>{row.userEmail ?? dash}</th>
                    <td>{row.label}</td>
                    <td>{row.status ? <span className={`${styles.badge} ${row.status === "ok" ? styles.up : styles.down}`}>{row.status === "ok" ? "ok" : "failed"}</span> : dash}</td>
                    <td className={styles.right}>{row.checkedAt ? formatStamp(row.checkedAt) : dash}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </Stack>
      </div>
    </Stack>
  );
}
