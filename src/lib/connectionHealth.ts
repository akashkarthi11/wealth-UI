import type { ApiUsageRow, ConnectionOverviewRow } from "./types";

// A connection with this share of its calls failing (or more) is shown as having errors; a stray failure among many calls is not.
const DEGRADED_RATE = 0.05;

export type Health = "healthy" | "degraded" | "failing" | "untested" | "off";
export const HEALTH_TEXT: Record<Health, string> = { healthy: "Healthy", degraded: "Some errors", failing: "Failing", untested: "Not tested", off: "Off" };

export interface Counts {
  calls: number;
  success: number;
  errors: number;
  averageMs: number;
}

// The outside calls are named "<service> <kind of call>" (and " (job <name>)"): the service is the text before the first space. The Gmail mailbox is counted under gmail.
export function countsByService(rows: ApiUsageRow[]): Map<string, Counts> {
  const found = new Map<string, Counts & { weighted: number }>();
  rows.forEach((row) => {
    const cut = row.name.indexOf(" ");
    const service = cut > 0 ? row.name.slice(0, cut) : row.name;
    const now = found.get(service) ?? { calls: 0, success: 0, errors: 0, averageMs: 0, weighted: 0 };
    now.calls += row.calls;
    now.success += row.success;
    now.errors += row.failures + row.clientErrors;
    now.weighted += row.averageMs * row.calls;
    found.set(service, now);
  });
  return new Map(Array.from(found, ([service, sum]) => [service, { calls: sum.calls, success: sum.success, errors: sum.errors, averageMs: sum.calls > 0 ? Math.round(sum.weighted / sum.calls) : 0 }]));
}

export const usageKey = (provider: string) => (provider === "gmail-user" ? "gmail" : provider);

// A connection's health from its switch, its last test and what its calls did in the period.
export function healthOf(row: ConnectionOverviewRow, counts: Counts | undefined): Health {
  if (!row.enabled) return "off";
  const calls = counts?.calls ?? 0;
  const errors = counts?.errors ?? 0;
  if (row.status === "failed" || (calls > 0 && counts?.success === 0)) return "failing";
  if (calls > 0 && errors / calls >= DEGRADED_RATE) return "degraded";
  if (row.status === "ok" || calls > 0) return "healthy";
  return "untested";
}

export interface ServiceHealth {
  row: ConnectionOverviewRow;
  counts: Counts | undefined;
  health: Health;
}
