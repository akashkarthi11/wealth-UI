import type { TransactionSummaryItem } from "./types";

// What every category screen shares: the groups, the names that are not real categories, and the dashboard's rows turned into one row per category.

// The groups a transaction sits in, named the same on every screen.
export const GROUP_LABEL: Record<string, string> = { expense: "Spending", investment: "Investments", liability: "Loans", income: "Income", transfer: "Transfers", own_payment: "Own payments" };
// The groups the dashboard counts, money going out first.
export const GROUP_ORDER = ["expense", "investment", "liability", "income"];
// The two groups a payment going out can sit in: a category can be moved from one to the other.
export const MONEY_OUT = ["expense", "investment"];
export const otherGroup = (kind: string): string | null => (kind === "expense" ? "investment" : kind === "investment" ? "expense" : null);

// The names an import gives when it knows no category: such a transaction is not categorised yet.
export const IMPORT_DEFAULTS = ["Bank SMS", "Bank alert", "Bank statement"];
export const NOT_CATEGORISED = "Not categorised";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const isUncategorised = (name: string): boolean => IMPORT_DEFAULTS.some((item) => same(item, name));

// Categories another ledger points at (lending, interest, rewards, own transfers, loans and cards): the server refuses to rename, move or give them.
export const LOCKED_CATEGORIES = ["Lend repayment", "Interest", "Cashback", "Credit card cashback", "Self transfer", "Loan repayment", "Credit card repayment"];
export const isLockedCategory = (name: string): boolean => LOCKED_CATEGORIES.some((item) => same(item, name));

// One category of one group: "Travel" and "Travel / stay" are one row named by the part before " / "; the import defaults are one row, "Not categorised".
export interface CategoryRow {
  key: string;
  label: string;
  kind: string;
  // What it is worth: what came in for an income category, what went out for any other.
  amount: number;
  count: number;
  trend: number[];
  // Every spelling the row stands for, as the server names them.
  parts: string[];
  // True for the row of transactions that carry no category yet.
  none: boolean;
  locked: boolean;
}

export function categoryRows(items: TransactionSummaryItem[]): CategoryRow[] {
  const by = new Map<string, CategoryRow>();
  // The spelling used most names the row.
  const most = new Map<string, number>();
  for (const item of items) {
    const kind = item.kind ?? "expense";
    const none = isUncategorised(item.label);
    const label = none ? NOT_CATEGORISED : item.label.split(" / ")[0].trim() || item.label || "Other";
    const key = `${kind}|${none ? "" : label.toLowerCase()}`;
    const amount = kind === "income" ? item.incoming : item.outgoing;
    const found = by.get(key);
    if (!found) {
      by.set(key, { key, label, kind, amount, count: item.count, trend: [...(item.trend ?? [])], parts: [item.label], none, locked: isLockedCategory(item.label) });
      most.set(key, item.count);
      continue;
    }
    if (!none && item.count > (most.get(key) ?? 0)) {
      found.label = label;
      most.set(key, item.count);
    }
    found.amount += amount;
    found.count += item.count;
    found.parts.push(item.label);
    found.locked = found.locked || isLockedCategory(item.label);
    (item.trend ?? []).forEach((value, index) => {
      found.trend[index] = (found.trend[index] ?? 0) + value;
    });
  }
  return Array.from(by.values());
}

// The total of one group: from the by-kind rows, else the sum of its categories.
export function groupTotal(kind: string, kinds: TransactionSummaryItem[], rows: CategoryRow[]): number {
  const entry = kinds.find((item) => item.kind === kind);
  if (entry) return kind === "income" ? entry.incoming : entry.outgoing;
  return rows.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.amount, 0);
}

export const groupCount = (kind: string, kinds: TransactionSummaryItem[], rows: CategoryRow[]): number =>
  kinds.find((item) => item.kind === kind)?.count ?? rows.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.count, 0);

// Spending categories whose name says investment: offered for a move when the Investments group is empty. A suggestion only; nothing moves by itself.
const INVESTMENT_WORDS = /invest|mutual|\bsip\b|stock|crypto|\bfunds?\b/i;
export const looksLikeInvestment = (rows: CategoryRow[]): CategoryRow[] =>
  rows.filter((row) => row.kind === "expense" && !row.none && !row.locked && INVESTMENT_WORDS.test(row.label)).sort((a, b) => b.amount - a.amount).slice(0, 3);
