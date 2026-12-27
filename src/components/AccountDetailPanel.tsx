"use client";

import Link from "next/link";

import { daysUntil, inDays } from "@/lib/billing";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney, formatStamp, formatWhole, humanKey } from "@/lib/format";
import type { Account, AccountDetail, AccountSplit } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { AccountStatusForm, ConfirmBalanceButton, FdTermsForm, RecordBalanceForm } from "./AccountAdminForms";
import styles from "./AccountDetailPanel.module.css";
import BalanceBadge from "./BalanceBadge";
import BillingForm from "./BillingForm";
import CardFace from "./CardFace";
import CardForm from "./CardForm";
import { Details } from "./Facts";
import facts from "./Facts.module.css";
import Grid, { Column } from "./Grid";
import Meter from "./Meter";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow, { type StatItem } from "./StatRow";

const CARD = "credit_card";
// A broker or fund account is valued by its holdings, so it has no balance to record.
const BY_HOLDINGS = ["demat_equity", "mutual_fund", "us_brokerage", "digital_gold", "digital_silver"];
const DASH = "—";

function SplitCard({ split, currency }: { split: AccountSplit; currency: string }) {
  const progress = split.goalAmount && split.estimatedBalance !== null ? Math.min(100, Math.round((split.estimatedBalance / split.goalAmount) * 100)) : null;
  return (
    <details className={styles.split}>
      <summary className={styles.splitSummary}>
        <span className={styles.main}>
          <b className={styles.name}>{split.name}</b>
          <small className={styles.meta}>{[split.purpose, split.goalAmount ? `Goal ${formatMoney(split.goalAmount, currency)}` : ""].filter(Boolean).join(" · ")}</small>
        </span>
        <span className={styles.amount}>
          <b>{formatMoney(split.estimatedBalance, currency)}</b>
          <BalanceBadge status={split.balanceStatus} />
        </span>
      </summary>
      {progress !== null ? <div className={styles.goal}><Meter thin value={progress} label={`${progress}% of the goal of ${split.name}`} /></div> : null}
      {split.moves.length === 0 ? (
        <p className={styles.empty}>No money moved in or out yet.</p>
      ) : (
        <ul className={styles.rows}>
          {split.moves.slice(0, 8).map((move) => (
            <li key={`${move.occurredAt}-${move.amount}`}>
              <span>{formatStamp(move.occurredAt)}{move.note ? ` · ${move.note}` : ""}</span>
              <b>{formatMoney(move.amount, currency)}</b>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

const dueLine = (day: string | null): string => (day ? `${formatDay(day)}, ${inDays(daysUntil(day))}` : "");

// The headline figures: the balance first, then what matters for this kind of account.
function figures(account: Account, isFixedDeposit: boolean): StatItem[] {
  const money = (amount: number | null) => (amount === null ? "Not set" : formatWhole(amount));
  const first: StatItem = { label: account.category === "LIABILITY" ? "Owed now" : "Balance", value: formatMoney(account.balance, account.currency), sub: account.balanceAsOf ? `As of ${formatStamp(account.balanceAsOf)}` : "No balance recorded yet" };
  if (account.subtypeCode === CARD) {
    const owed = (account.billedAmount ?? 0) + (account.unbilledAmount ?? 0);
    return [
      first,
      { label: "Billed", value: money(account.billedAmount), sub: account.nextDueOn ? `Due ${dueLine(account.nextDueOn)}` : "On the last bill" },
      { label: "Unbilled", value: money(account.unbilledAmount), sub: "Spent since the last bill" },
      { label: "You can spend", value: account.creditLimit ? formatWhole(Math.max(account.creditLimit - owed, 0)) : "Not set", sub: account.creditLimit ? `of ${formatWhole(account.creditLimit)}` : "Set the limit below" },
    ];
  }
  if (isFixedDeposit) {
    const left = account.fdMaturityOn ? daysUntil(account.fdMaturityOn.slice(0, 10)) : null;
    return [
      first,
      { label: "Amount deposited", value: formatMoney(account.fdPrincipal, account.currency), sub: account.fdBookedOn ? `Booked on ${formatDay(account.fdBookedOn)}` : undefined },
      { label: "Matures on", value: formatDay(account.fdMaturityOn) || DASH, sub: left === null ? undefined : left >= 0 ? inDays(left) : "Matured" },
    ];
  }
  if (account.category === "LIABILITY") return [first, { label: "Next payment", value: formatDay(account.nextDueOn) || "Not set", sub: account.nextDueOn ? inDays(daysUntil(account.nextDueOn)) : "Set the due date below" }];
  return [first];
}

// One account: its balance and status, card or deposit figures, balance history and the splits inside it.
export default function AccountDetailPanel({ accountId, canEdit = false }: { accountId: string; canEdit?: boolean }) {
  const { data, loading, error, reload } = useApi<AccountDetail>(ENDPOINTS.accounts.detail, { id: accountId });

  if (loading && !data) return <StateMessage kind="loading" text="Loading the account…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The account could not be loaded."} onRetry={reload} />;

  const { account, balances, splits } = data;
  const isCard = account.subtypeCode === CARD;
  const isFixedDeposit = account.subtypeCode === "fixed_deposit" || account.fdPrincipal !== null || account.fdMaturityOn !== null;
  const hasBalance = account.status === "active" && !BY_HOLDINGS.includes(account.subtypeCode);
  const due = (account.billedAmount ?? 0) > 0 && account.nextDueOn;
  const billing = account.category === "LIABILITY" ? (
    <Panel title="Bill date and due date" hint="They set the reminders on Home.">
      <BillingForm key={`${account.billDay}-${account.dueDay}`} account={account} onSaved={reload} />
    </Panel>
  ) : null;
  return (
    <Stack>
      <Link href={ROUTES.banks} className={styles.back}>‹ Banks</Link>
      <PageHead title={account.accountName} sub={<span className={styles.sub}>{[account.bankName, humanKey(account.subtypeCode), account.maskedIdentifier ? `••${account.maskedIdentifier}` : "", account.currency].filter(Boolean).join(" · ")}<BalanceBadge status={account.balanceStatus} /></span>}>
        {canEdit && hasBalance ? <ConfirmBalanceButton account={account} onSaved={reload} /> : null}
      </PageHead>
      <StatRow items={figures(account, isFixedDeposit)} />
      {account.combinedCardId ? <p className={facts.empty}>This account shares its balance with a credit card. When you enter the bank's combined figure, only the part above the card's available credit is kept as savings, and interest runs on that part.</p> : null}
      {isCard ? (
        <Grid split="right">
          <Column>
            <CardFace name={account.accountName} kind={account.bankName} digits={account.maskedIdentifier} owed={formatMoney(account.balance, account.currency)}
              dateLabel={due ? "Due" : "Next bill"} date={formatDay(due ? account.nextDueOn : account.nextBillOn)} />
            {billing}
          </Column>
          <Panel title="Limit, billed and unbilled" hint="From you or from a statement. Each can be left empty.">
            <CardForm key={`${account.creditLimit}-${account.billedAmount}-${account.unbilledAmount}`} account={account} onSaved={reload} />
          </Panel>
        </Grid>
      ) : billing}
      {isFixedDeposit ? (
        <Panel title="Deposit terms">
          <Details items={[
            { label: "Amount deposited", value: formatMoney(account.fdPrincipal, account.currency) },
            { label: "Booked on", value: formatDay(account.fdBookedOn) || DASH },
            { label: "Matures on", value: formatDay(account.fdMaturityOn) || DASH },
            { label: "Interest paid", value: account.fdPayout ? humanKey(account.fdPayout) : DASH },
            { label: "Interest added", value: account.fdCompounding ? humanKey(account.fdCompounding) : DASH },
          ]} />
          {canEdit ? <FdTermsForm key={`${account.fdPrincipal}-${account.fdMaturityOn}-${account.fdPayout}-${account.fdCompounding}`} account={account} onSaved={reload} /> : null}
        </Panel>
      ) : null}
      {splits.length > 0 ? (
        <Panel title="Splits" hint="Pots inside this account. They are part of its balance, not added to it.">
          <div className={styles.list}>
            {splits.map((split) => (
              <SplitCard key={split.id} split={split} currency={account.currency} />
            ))}
          </div>
        </Panel>
      ) : null}
      <Panel title="Balance history" hint="The latest saved balances, newest first.">
        {balances.length === 0 ? (
          <StateMessage kind="empty" text="No balances saved yet." />
        ) : (
          <RowList label="Balance history" rows={balances.map((row) => ({ key: row.asOf, title: formatStamp(row.asOf), sub: row.note ?? undefined, value: formatMoney(row.balance, account.currency), note: <BalanceBadge status={row.status} /> }))} />
        )}
      </Panel>
      {canEdit ? (
        <Panel title="Manage this account" hint="Only an admin sees this.">
          <div className={styles.manage}>
            {hasBalance ? <RecordBalanceForm account={account} onSaved={reload} /> : null}
            <AccountStatusForm key={account.status} account={account} onChanged={reload} />
          </div>
        </Panel>
      ) : null}
    </Stack>
  );
}
