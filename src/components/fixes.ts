import { bankRoute, ROUTES } from "@/lib/constants";
import type { Account, TransactionSummary } from "@/lib/types";

import { whole } from "./DashboardShared";

// One thing to fix so the numbers are complete: shown in the notification bell, and gone by itself once it is done.
export interface Fix {
  key: string;
  title: string;
  detail: string;
  href: string;
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// A reported balance (from a screenshot or statement) is normal; these are the ones worth a look.
export const needsAttention = (account: Account) =>
  account.balance === null || account.balanceStatus === "estimated" || account.balanceStatus === "stale" || account.balanceStatus === "unknown";

// The category the bank-alert import gives an entry it could not place: money spent there has no real category yet.
const UNCATEGORISED = "bank alert";
const UNASSIGNED = "Unassigned";

// What to fix first so the numbers are complete: balances not recorded, transactions with no account, bank alerts with no category, a deposit with no maturity date.
export function fixesOf(accounts: Account[], everything: TransactionSummary | null): Fix[] {
  const fixes: Fix[] = [];
  const attention = accounts.filter(needsAttention);
  if (attention.length > 0) {
    fixes.push({ key: "balances", title: `Record ${plural(attention.length, "account balance", "account balances")}`, detail: "Cash is missing from your net worth", href: ROUTES.banks });
  }
  const unassigned = everything?.byAccount.find((item) => item.label === UNASSIGNED);
  if (unassigned && unassigned.count > 0) {
    fixes.push({ key: "unassigned", title: `${plural(unassigned.count, "transaction has", "transactions have")} no account`, detail: "They are left out of the account views", href: ROUTES.transactions });
  }
  const alerts = everything?.byCategory.find((item) => (item.kind ?? "expense") === "expense" && item.label.trim().toLowerCase() === UNCATEGORISED);
  if (alerts && alerts.count > 0) {
    fixes.push({ key: "alerts", title: `Categorise ${plural(alerts.count, "bank alert", "bank alerts")}`, detail: `${whole(alerts.outgoing)} of spending has no category`, href: ROUTES.transactions });
  }
  const deposit = accounts.find((account) => account.subtypeCode === "fixed_deposit" && account.fdMaturityOn === null);
  if (deposit) {
    fixes.push({ key: "maturity", title: "Add the fixed deposit's maturity date", detail: deposit.fdPrincipal === null ? deposit.accountName : `${whole(deposit.fdPrincipal)} · ${deposit.accountName}`, href: bankRoute(deposit.id) });
  }
  return fixes;
}
