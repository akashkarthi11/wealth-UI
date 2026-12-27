"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { type Health, type ServiceHealth } from "@/lib/connectionHealth";
import { ROUTES } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { ConnectionOverviewRow } from "@/lib/types";

import styles from "./ConnectionHealth.module.css";
import HealthStatus from "./HealthStatus";
import { ChevronIcon, PulseIcon } from "./icons";

const number = (value: number) => value.toLocaleString("en-IN");
const percent = (errors: number, calls: number) => (calls === 0 ? "0%" : `${((errors / calls) * 100).toFixed(errors / calls < 0.01 ? 2 : 0)}%`);
const dotClass = (health: Health) => (health === "healthy" ? styles.phUp : health === "failing" ? styles.phDown : health === "degraded" ? styles.phWarn : styles.off);

export interface PhoneProps {
  rows: ServiceHealth[];
  usageReady: boolean;
  lastSync: Map<string, string>;
  tested: Record<string, "ok" | "failed">;
  testing: string;
  onTest: (provider: string) => void;
  system: { parts: { label: string; tone: string }[]; at: string; busy: boolean; error: string; onCheck: () => void };
  totals: { calls: number; errors: number };
  period: string;
  scopeText: string;
  filters: ReactNode;
  users: ConnectionOverviewRow[];
  usersEmptyText: string;
}

// The phone layout of Connection health: what is broken first (with the reason and Test within thumb reach), the system, the working services as quiet rows that open on a tap,
// then the period's totals (the filters open from there) and the users' own connections. A wide screen shows the tables instead.
export default function ConnectionHealthPhone({ rows, usageReady, lastSync, tested, testing, onTest, system, totals, period, scopeText, filters, users, usersEmptyText }: PhoneProps) {
  const [open, setOpen] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const broken = rows.filter((item) => item.health === "failing" || item.health === "degraded");
  const others = rows.filter((item) => item.health !== "failing" && item.health !== "degraded");
  const active = rows.filter((item) => item.health !== "off").length;
  const checked = (provider: string) => (lastSync.get(provider) ? formatStamp(lastSync.get(provider)) : "never");

  const testButton = (item: ServiceHealth, primary: boolean, label: string) => (
    <button type="button" className={`${styles.button} ${primary ? styles.primary : ""}`} onClick={() => onTest(item.row.provider)} disabled={testing !== ""} aria-label={`${label} ${item.row.label}`}>
      <PulseIcon /> {testing === item.row.provider ? "Testing…" : label}
    </button>
  );
  const testResult = (provider: string) => (tested[provider] ? <span className={`${styles.phBadge} ${tested[provider] === "ok" ? styles.badgeUp : styles.badgeDown}`}>{tested[provider]}</span> : null);

  return (
    <div className={styles.phone}>
      {broken.map((item) => {
        const calls = item.counts?.calls ?? 0;
        const errors = item.counts?.errors ?? 0;
        const failing = item.health === "failing";
        const reason = !failing ? "Some calls are failing" : item.row.status === "failed" ? "The last test failed" : "Every call in this period failed";
        return (
          <section key={item.row.provider} className={`${styles.alert} ${failing ? styles.alertDown : styles.alertWarn}`} aria-label={`${item.row.label} needs attention`}>
            <div className={styles.head}>
              <div>
                <p className={`${styles.eyebrow} ${failing ? styles.textDown : styles.textWarn}`}>Needs attention</p>
                <h2 className={styles.name}>{item.row.label}</h2>
              </div>
              <HealthStatus health={item.health} />
            </div>
            <p className={styles.reason}>
              {reason}.{calls > 0 ? ` ${number(errors)} of ${number(calls)} calls failed in ${period} (${percent(errors, calls)}).` : ""}
            </p>
            <p className={styles.small}>Last checked {checked(item.row.provider)}</p>
            <div className={styles.actions}>
              {testButton(item, true, "Test again")}
              <Link href={`${ROUTES.myConnections}?tab=common`} className={styles.button}>Fix</Link>
            </div>
            {testResult(item.row.provider) ? <p className={styles.small}>Test result: {testResult(item.row.provider)}</p> : null}
          </section>
        );
      })}

      <section className={styles.card} aria-label="System">
        <div className={styles.head}>
          <h2 className={styles.title}>System</h2>
          <button type="button" className={styles.link} onClick={system.onCheck} disabled={system.busy}>{system.busy ? "Checking…" : "Check again"}</button>
        </div>
        {system.error ? <p className={styles.phErrorText} role="status">{system.error}</p> : null}
        <div className={styles.phChips}>
          {system.parts.map((part) => (
            <span key={part.label} className={styles.phChip}>
              <i className={`${styles.dot} ${part.tone === "up" ? styles.phUp : part.tone === "down" ? styles.phDown : styles.phWarn}`} aria-hidden="true" />
              {part.label} {part.tone === "up" ? "up" : part.tone === "down" ? "down" : "not reported"}
            </span>
          ))}
        </div>
        {system.at ? <p className={styles.small}>Checked at {system.at}.</p> : null}
        {system.parts.some((part) => part.tone === "down") ? <Link href={`${ROUTES.settings}/environment`} className={styles.button}>Fix in Environment config</Link> : null}
      </section>

      <section className={styles.card} aria-label="Working services">
        <div className={styles.head}>
          <h2 className={styles.title}>{broken.length > 0 ? "The rest" : "Services"}</h2>
          <span className={styles.small}>{active - broken.length} working</span>
        </div>
        <ul className={styles.list}>
          {others.map((item) => {
            const isOff = item.health === "off";
            const isOpen = open === item.row.provider;
            const counts = item.counts;
            return (
              <li key={item.row.provider}>
                <button type="button" className={styles.row} onClick={() => setOpen(isOpen ? "" : item.row.provider)} aria-expanded={isOpen}>
                  <i className={`${styles.dot} ${dotClass(item.health)}`} aria-hidden="true" />
                  <span className={styles.text}>
                    <b>{item.row.label}</b>
                    <small>{isOff ? "Switched off" : !usageReady ? "…" : counts ? `${number(counts.calls)} calls · ${number(counts.errors)} errors · ${number(counts.averageMs)} ms` : "No calls in this period"}</small>
                  </span>
                  {isOff ? <HealthStatus health="off" /> : null}
                  <span className={`${styles.chev} ${isOpen ? styles.chevOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
                </button>
                {isOpen ? (
                  <div className={styles.more}>
                    <p className={styles.kv}><span>Health</span><HealthStatus health={item.health} /></p>
                    <p className={styles.kv}><span>Scope</span><span>{item.row.scope === "user" ? "Per user" : "Shared"}</span></p>
                    <p className={styles.kv}><span>Last checked</span><span>{checked(item.row.provider)}</span></p>
                    <div className={styles.actions}>{testButton(item, false, "Test")}{testResult(item.row.provider)}</div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.card} aria-label="Totals">
        <div className={styles.head}>
          <h2 className={styles.title}>Last {period}</h2>
          <button type="button" className={styles.link} onClick={() => setShowFilters((now) => !now)} aria-expanded={showFilters}>{showFilters ? "Hide filters" : "Filters"}</button>
        </div>
        <p className={styles.small}>{scopeText}</p>
        <Link href={`${ROUTES.settings}/api-usage`} className={styles.link}>Open API usage</Link>
        {showFilters ? <div className={styles.phFilters}>{filters}</div> : null}
        <div className={styles.kpis}>
          <div className={styles.kpi}><small>Calls</small><b>{usageReady ? number(totals.calls) : "…"}</b></div>
          <div className={styles.kpi}><small>Errors</small><b className={totals.errors > 0 ? styles.textWarn : undefined}>{usageReady ? number(totals.errors) : "…"}</b></div>
          <div className={styles.kpi}><small>Failing</small><b className={rows.some((item) => item.health === "failing") ? styles.textDown : undefined}>{rows.filter((item) => item.health === "failing").length}</b></div>
          <div className={styles.kpi}><small>On</small><b>{active} of {rows.length}</b></div>
        </div>
      </section>

      <section className={styles.card} aria-label="User connections">
        <div className={styles.head}>
          <h2 className={styles.title}>User connections</h2>
          <span className={styles.small}>{users.length}</span>
        </div>
        {users.length === 0 ? <p className={styles.small}>{usersEmptyText}</p> : null}
        <ul className={styles.list}>
          {users.map((row, index) => (
            <li key={`${row.userEmail ?? ""}|${row.provider}|${index}`} className={styles.userRow}>
              <span className={styles.text}>
                <b>{row.label}</b>
                <small>{row.userEmail ?? ""}{row.checkedAt ? ` · ${formatStamp(row.checkedAt)}` : " · never checked"}</small>
              </span>
              {row.status ? <span className={`${styles.phBadge} ${row.status === "ok" ? styles.badgeUp : styles.badgeDown}`}>{row.status === "ok" ? "ok" : "failed"}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
