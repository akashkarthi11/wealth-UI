"use client";

import { useState } from "react";

import { ordinal } from "@/lib/billing";
import { bankRoute, ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatStamp, formatWhole, humanKey } from "@/lib/format";
import type { Account, AccountsOverview } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import AddAccountForm from "./AddAccountForm";
import BalanceBadge from "./BalanceBadge";
import styles from "./BanksPanel.module.css";
import Button from "./Button";
import CardWallet from "./CardWallet";
import Chip from "./Chip";
import { PlusIcon } from "./icons";
import Mono from "./Mono";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import RowList, { type RowItem } from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow, { type StatItem } from "./StatRow";

const CARD = "credit_card";
const RUPEES = "INR";

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
const rupees = (accounts: Account[]): number => accounts.filter((account) => account.currency === RUPEES).reduce((sum, account) => sum + (account.balance ?? 0), 0);
const digits = (account: Account): string => (account.maskedIdentifier ? `••${account.maskedIdentifier}` : "");
const joined = (parts: string[]): string => parts.filter(Boolean).join(" · ");

function accountRow(account: Account): RowItem {
  return {
    key: account.id,
    href: bankRoute(account.id),
    lead: <Mono name={account.bankName} />,
    title: account.accountName,
    sub: joined([account.bankName, humanKey(account.subtypeCode), digits(account)]),
    value: formatMoney(account.balance, account.currency),
    note: <span className={styles.state}><BalanceBadge status={account.balanceStatus} />{account.balanceAsOf ? <span className={styles.asOf}>{formatStamp(account.balanceAsOf)}</span> : null}</span>,
  };
}

function loanRow(account: Account): RowItem {
  return { ...accountRow(account), sub: joined([account.bankName, digits(account), account.dueDay ? `Paid on the ${ordinal(account.dueDay)}` : ""]) };
}

function closedRow(account: Account): RowItem {
  return { key: account.id, href: bankRoute(account.id), lead: <Mono name={account.bankName} />, title: account.accountName, sub: joined([account.bankName, humanKey(account.subtypeCode), digits(account)]), value: <Chip>Closed</Chip> };
}

// Every bank account, wallet, card and loan the user has, with the totals at the top. Rupee balances only are added up.
export default function BanksPanel({ canAdd = false }: { canAdd?: boolean }) {
  const { data, loading, error, reload } = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const [adding, setAdding] = useState(false);

  if (loading && !data) return <StateMessage kind="loading" text="Loading your accounts…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Accounts could not be loaded."} onRetry={reload} />;

  // A fixed deposit is an investment even when a bank holds it (owner, 2026-12-01): it is listed on Investments, so it is left out here and out of the totals.
  const all = data.banks.flatMap((bank) => bank.accounts).filter((account) => account.category !== "INVESTMENT");
  const cards = all.filter((account) => account.subtypeCode === CARD);
  const loans = all.filter((account) => account.category === "LIABILITY" && account.subtypeCode !== CARD);
  const held = all.filter((account) => account.category !== "LIABILITY" && account.subtypeCode !== CARD);
  const closed = data.closedAccounts ?? [];
  const banks = [...new Set(all.map((account) => account.bankName))];

  const cash = data.banks.reduce((sum, bank) => sum + bank.totals.casa, 0);
  const limited = cards.filter((card) => card.currency === RUPEES && (card.creditLimit ?? 0) > 0);
  const limit = limited.reduce((sum, card) => sum + (card.creditLimit ?? 0), 0);
  const nextDue = cards.map((card) => card.nextDueOn ?? "").filter(Boolean).sort()[0];
  const stats: StatItem[] = [
    { label: "In banks and wallets", value: formatWhole(cash), sub: count(held.length, "account") },
    ...(cards.length > 0 ? [{ label: "Cards owed", value: formatWhole(rupees(cards)), sub: nextDue ? `Next payment due ${formatDay(nextDue)}` : count(cards.length, "card") }] : []),
    ...(limited.length > 0 ? [{ label: "Credit you can use", value: formatWhole(Math.max(limit - rupees(limited), 0)), sub: `of ${formatWhole(limit)}` }] : []),
    ...(loans.length > 0 ? [{ label: "Loans left", value: formatWhole(rupees(loans)), sub: count(loans.length, "loan") }] : []),
  ];
  const parts = [held.length > 0 ? count(held.length, "account") : "", cards.length > 0 ? count(cards.length, "card") : "", loans.length > 0 ? count(loans.length, "loan") : ""].filter(Boolean);
  const summary = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] ?? "Bank accounts, wallets, cards and loans";
  const lists = (
    <>
      {held.length > 0 ? <Panel title="Bank accounts and wallets"><RowList rows={held.map(accountRow)} label="Bank accounts and wallets" /></Panel> : null}
      {loans.length > 0 ? <Panel title="Loans" hint="What is still to be paid back."><RowList rows={loans.map(loanRow)} label="Loans" /></Panel> : null}
      {closed.length > 0 ? (
        <Panel title="Closed accounts" hint="Not counted in the totals. Their history stays on Transactions.">
          <RowList rows={closed.map(closedRow)} label="Closed accounts" />
        </Panel>
      ) : null}
    </>
  );
  return (
    <Stack>
      <PageHead title="Banks" sub={summary}>
        {canAdd ? <Button look="primary" onClick={() => setAdding((now) => !now)} aria-expanded={adding}><PlusIcon />Add account</Button> : null}
      </PageHead>
      {canAdd ? <AddAccountForm kind="bank" open={adding} onOpenChange={setAdding} onSaved={reload} institutions={banks} /> : null}
      {all.length > 0 ? <StatRow items={stats} /> : null}
      <RefreshBar fetchedAt={data.fetchedAt} stale={data.stale} endpoint={ENDPOINTS.accounts.refresh} reload={reload} />
      {all.length === 0 ? <StateMessage kind="empty" text={canAdd ? "No accounts yet. Add the first one with Add account." : "Accounts are created from your bank emails and SMS: connect Gmail or the phone app first."} /> : null}
      {cards.length > 0 ? (
        <div className={styles.layout}>
          <div className={styles.lists}>{lists}</div>
          <div className={styles.wallet}><CardWallet cards={cards} total={formatWhole(rupees(cards))} /></div>
        </div>
      ) : lists}
    </Stack>
  );
}
