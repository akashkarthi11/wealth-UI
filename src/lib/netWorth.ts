import type { AccountTotals, NetWorthHistory, NetWorthPoint } from "./types";

// The range the net worth chart opens on; the Overview and the side menu start this read early.
export const DEFAULT_RANGE = "3M";

// The saved days before today, then today's live total, so a line ends where the totals do.
export function withToday(history: NetWorthHistory, totals: AccountTotals): NetWorthPoint[] {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const points = history.points.filter((point) => point.date < today);
  points.push({ date: today, casa: totals.casa, investment: totals.investment, liability: totals.liability, netWorth: totals.netWorth, source: "live" });
  return points;
}
