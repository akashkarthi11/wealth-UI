"use client";

import Link from "next/link";
import { useCallback, useEffect } from "react";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { DEFAULT_RANGE } from "@/lib/netWorth";
import type { AccountsOverview, InterestView, Investments, PeopleOverview, TransactionSummary } from "@/lib/types";
import { prefetch, useApi } from "@/lib/useApi";

import AiChat from "./AiChat";
import { plural } from "./fixes";
import MoneyHealth from "./MoneyHealth";
import MoneyMap from "./MoneyMap";
import NeedsAttention from "./NeedsAttention";
import NetWorthTrend from "./NetWorthTrend";
import OverviewMonth from "./OverviewMonth";
import OverviewTrends from "./OverviewTrends";
import styles from "./OverviewPanel.module.css";
import OwnOwe from "./OwnOwe";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import UpcomingBills from "./UpcomingBills";

// The month-by-month reads of the Overview: every month on record, one kind each.
const INCOME = { kind: "income" };
const SPENDING = { kind: "expense" };
// Card and loan repayments (kind liability): paid out of a bank account, not spending.
const REPAYMENTS = { kind: "liability" };
const INVESTED = { kind: "investment" };
// The sections that appear only after the accounts have loaded ask for these reads. They start now, together with the page's own, so the page waits for one round of calls, not two.
const LATER_READS = [
  [ENDPOINTS.transactions.workflowList],
  [ENDPOINTS.gmail.status],
  [ENDPOINTS.sms.deviceList],
  [ENDPOINTS.broker.status],
  [ENDPOINTS.zerodha.status],
  [ENDPOINTS.upstox.status],
  [ENDPOINTS.indstocks.status],
  [ENDPOINTS.groww.status],
  [ENDPOINTS.bills.alerts, {}],
  [ENDPOINTS.bills.subscriptions, {}],
  [ENDPOINTS.life.plannerView],
  [ENDPOINTS.accounts.netWorthHistory, { range: DEFAULT_RANGE }],
] as const;

// The Overview, the whole picture first: the net worth and its line beside what you own and owe, then where the money sits beside what needs you,
// then the next two weeks beside this month. The greeting is in the top bar. Each section loads on its own.
export default function OverviewPanel() {
  const { data, loading, error, reload } = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  // The other sections load on their own: one that fails or is slow leaves the rest of the page as it is.
  const income = useApi<TransactionSummary>(ENDPOINTS.transactions.summary, INCOME);
  const spending = useApi<TransactionSummary>(ENDPOINTS.transactions.summary, SPENDING);
  const repayments = useApi<TransactionSummary>(ENDPOINTS.transactions.summary, REPAYMENTS);
  const invested = useApi<TransactionSummary>(ENDPOINTS.transactions.summary, INVESTED);
  const investments = useApi<Investments>(ENDPOINTS.investments.list);
  const people = useApi<PeopleOverview>(ENDPOINTS.people.list);
  const interest = useApi<InterestView>(ENDPOINTS.interest.view);
  useEffect(() => prefetch(LATER_READS), []);

  const reloadIncome = income.reload;
  const reloadSpending = spending.reload;
  const reloadRepayments = repayments.reload;
  const reloadInvested = invested.reload;
  const reloadInvestments = investments.reload;
  const reloadPeople = people.reload;
  const reloadInterest = interest.reload;
  // The pull refreshes every card, not only the accounts.
  const reloadAll = useCallback(() => {
    reload();
    reloadIncome();
    reloadSpending();
    reloadRepayments();
    reloadInvested();
    reloadInvestments();
    reloadPeople();
    reloadInterest();
  }, [reload, reloadIncome, reloadSpending, reloadRepayments, reloadInvested, reloadInvestments, reloadPeople, reloadInterest]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading your overview…" />
  if (error || !data) return <StateMessage kind="error" text={error || "The overview could not be loaded."} onRetry={reload} />;

  const accounts = data.banks.flatMap((bank) => bank.accounts);
  // How many accounts stand behind each part of the net worth; the investments say their gain once the holdings have loaded.
  const held = [...accounts, ...data.investmentAccounts];
  const countOf = (category: string) => held.filter((account) => account.category === category).length;
  const gain = investments.data && investments.data.holdingCount > 0 ? investments.data.gainPercent : null;
  const notes = {
    casa: plural(countOf("CASA"), "account", "accounts"),
    investment: gain === null ? plural(countOf("INVESTMENT"), "account", "accounts") : `${gain >= 0 ? "+" : "−"}${Math.abs(gain).toFixed(1)}% on invested`,
    liability: plural(countOf("LIABILITY"), "card or loan", "cards and loans"),
  };
  const firstTime = data.banks.length === 0 && data.investmentAccounts.length === 0;
  return (
    <Stack>
      {firstTime ? (
        <section className={styles.start} aria-label="Get started">
          <h2 className={styles.startTitle}>Get started</h2>
          <ol className={styles.steps}>
            <li><Link href={ROUTES.myConnections} className={styles.step}><b>1. Connect a source</b><small>Link Gmail or a bank so your data can come in.</small></Link></li>
            <li><Link href={ROUTES.banks} className={styles.step}><b>2. Check your banks</b><small>See your accounts and balances.</small></Link></li>
            <li><Link href={ROUTES.alerts} className={styles.step}><b>3. Set up alerts</b><small>Get told when something needs you.</small></Link></li>
          </ol>
        </section>
      ) : null}
      <div className={styles.lead}>
        <NetWorthTrend totals={data.totals} />
        <OwnOwe totals={data.totals} notes={notes} lent={people.data?.totals.owed} />
      </div>
      <RefreshBar fetchedAt={data.fetchedAt} stale={data.stale} endpoint={ENDPOINTS.accounts.refresh} reload={reloadAll} />
      <div className={styles.lead}>
        <MoneyMap accounts={held} />
        <NeedsAttention />
      </div>
      <div className={styles.pair}>
        <UpcomingBills accounts={accounts} />
        <OverviewMonth income={income.data} spending={spending.data} repayments={repayments.data} invested={invested.data} />
      </div>
      <MoneyHealth />
      <details className={styles.trends}>
        <summary className={styles.trendsSummary}>Trends and spending breakdown</summary>
        <div className={styles.trendsBody}>
          <OverviewTrends income={income.data} spending={spending.data} interest={interest.data} />
        </div>
      </details>
      <AiChat />
    </Stack>
  );
}
