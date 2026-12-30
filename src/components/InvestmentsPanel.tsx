"use client";

import Link from "next/link";
import { useState } from "react";

import { apiPost } from "@/lib/api";
import { bankRoute, ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney, formatStamp, isMoneyMasked, maskFigure } from "@/lib/format";
import type { Account, AccountsOverview, Bond, BondList, BrokerFetchAll, BrokerFetchRow, Holding, Investments, OrderBlockBoard, OrderBlockBoardRow } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import AddAccountForm from "./AddAccountForm";
import BalanceBadge from "./BalanceBadge";
import BarRows, { type BarRow } from "./BarRows";
import { BondPayoutList, couponLine } from "./BondFields";
import Button from "./Button";
import Chip, { type ChipTone } from "./Chip";
import { Details } from "./Facts";
import Grid from "./Grid";
import HoldingForm from "./HoldingForm";
import { AdvisorIcon, ChevronIcon, HistoryIcon, PlusIcon, RefreshIcon } from "./icons";
import InvestmentsManage from "./InvestmentsManage";
import styles from "./InvestmentsPanel.module.css";
import Mono from "./Mono";
import NetWorthTrend from "./NetWorthTrend";
import Notice from "./Notice";
import { AI_WORD, AiChip, BIAS_WORD, blockRange, SIGNAL_WORD, SignalChip, STATE_WORD } from "./OrderBlockParts";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import RowList from "./RowList";
import Seg from "./Seg";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow, { type StatItem } from "./StatRow";
import StockListPanel from "./StockListPanel";

// The classes the owner thinks in; any other asset class keeps its own name.
const ASSET_LABELS: Record<string, string> = {
  gold: "Digital gold",
  silver: "Digital silver",
  in_stock: "Indian stocks",
  us_stock: "US stocks",
  bond: "Bonds",
  mutual_fund: "Mutual funds",
  deposit: "Fixed deposits",
};

function classOf(holding: Holding): string {
  const key = holding.assetClass;
  if (key === "precious_metal") return /silver/i.test(`${holding.name} ${holding.symbol}`) ? "silver" : "gold";
  if (key === "us_equity" || key === "us_etf") return "us_stock";
  if (key === "indian_equity") return "in_stock";
  if (key === "indian_mutual_fund") return "mutual_fund";
  if (/bond/i.test(key)) return "bond";
  return key;
}
const BROKER_NAMES: Record<string, string> = { "angel-one": "Angel One", zerodha: "Zerodha", upstox: "Upstox", indstocks: "INDstocks", groww: "Groww" };
function brokerResult(row: BrokerFetchRow): string {
  if (row.state === "sign_in_needed") return "sign in again in Connections";
  if (row.state === "running") return "still fetching; look again in a minute";
  return row.note || (row.state === "done" ? "fetched" : "could not be fetched");
}

// Fund units come from a statement; older than this they may miss a buy or sell made since.
const STALE_UNITS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
function staleUnitsDays(holding: Holding): number | null {
  if (holding.assetClass !== "indian_mutual_fund" || !holding.holdingAsOf) return null;
  const days = Math.floor((Date.now() - new Date(holding.holdingAsOf).getTime()) / DAY_MS);
  return days > STALE_UNITS_DAYS ? days : null;
}
const UNIT_LABELS: Record<string, string> = { share: "shares", unit: "units", g: "grams" };

const QUANTITY_FORMAT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 8 });
const PERCENT_FORMAT = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });

const signed = (amount: number, currency: string) => (amount > 0 ? "+" : "") + formatMoney(amount, currency);
const toneOf = (gain: number | null): "pos" | "neg" | undefined => (gain === null || gain === 0 ? undefined : gain > 0 ? "pos" : "neg");

function Gain({ gain, percent, currency }: { gain: number | null; percent: number | null; currency: string }) {
  if (gain === null) return <span>—</span>;
  return (
    <span className={styles.gain} data-tone={toneOf(gain)}>
      {signed(gain, currency)}
      {percent !== null ? ` (${PERCENT_FORMAT.format(percent)}%)` : ""}
    </span>
  );
}

const ADVICE_TONE: Record<string, ChipTone> = { BUY: "pos", SELL: "neg", HOLD: "warn" };

// The Stock Advisor verdict of a stock as a chip (BUY, SELL or HOLD); nothing for a stock never run or one the advisor could not decide (DATA REQUIRED).
function AdvisorBadge({ decision, at }: { decision: string | null; at: string | null }) {
  const chipTone = decision ? ADVICE_TONE[decision] : undefined;
  if (!decision || !chipTone) return null;
  const label = `AI advisor: ${decision}${at ? ` (${formatDay(at)})` : ""}`;
  return <span title={label} aria-label={label}><Chip tone={chipTone}>{decision}</Chip></span>;
}

// The latest Order Block scan of a share, matched by its symbol; the scan stores no suffix such as -EQ.
const blockOf = (rows: Map<string, OrderBlockBoardRow>, holding: Holding) => rows.get(holding.symbol.toUpperCase().replace(/-EQ$/, ""));

// One visible line: the block label with its 0 to 100 score, the signal, the AI check and the nearest block with its distance.
function BlockLine({ row }: { row: OrderBlockBoardRow | undefined }) {
  if (!row) return <small className={styles.blockLine}>Order block: not scanned yet</small>;
  const side = row.zoneType === "bullish" ? "support" : "resistance";
  const where = row.zoneDistancePct == null ? "" : ` · ${row.zoneDistancePct.toFixed(2)}% ${row.zoneType === "bullish" ? "below" : "above"}`;
  const labelTone = row.label === "bullish" ? "pos" : row.label === "bearish" ? "neg" : undefined;
  return (
    <small className={styles.blockLine}>
      <span>Order block: <b className={styles.gain} data-tone={labelTone}>{row.label === "choppy" ? "Choppy" : `${row.label === "bullish" ? "Bullish" : "Bearish"} ${row.score}/100`}</b></span>
      <SignalChip row={row} />
      <AiChip row={row} confidence />
      <span>{row.zoneLow != null ? `${row.zoneState ? STATE_WORD[row.zoneState].toLowerCase() : ""} ${side} ${blockRange(row.zoneLow, row.zoneHigh)}${where}`.trim() : "no block near the price"}</span>
    </small>
  );
}

// The rest of the Order Block scan, shown when a holding is opened.
function blockMeta(row: OrderBlockBoardRow | undefined): Array<[string, string]> {
  if (!row) return [["Order block", "Not scanned yet"]];
  const meta: Array<[string, string]> = [
    ["Signal", row.signal ? SIGNAL_WORD[row.signal] : "None"],
    ["Order block", row.label === "choppy" ? "Choppy" : `${row.label === "bullish" ? "Bullish" : "Bearish"} · score ${row.score} / 100`],
    ["Bias day · 15 min", `${BIAS_WORD[row.biasDay]} · ${BIAS_WORD[row.bias15m]}`],
    ["Support block", row.supportLow == null ? "None" : blockRange(row.supportLow, row.supportHigh)],
    ["Resistance block", row.resistanceLow == null ? "None" : blockRange(row.resistanceLow, row.resistanceHigh)],
  ];
  if (row.weekBias) meta.push(["Weekly blocks", `${BIAS_WORD[row.weekBias]} · support ${blockRange(row.weekSupportLow, row.weekSupportHigh)} · resistance ${blockRange(row.weekResistanceLow, row.weekResistanceHigh)}`]);
  if (row.aiVerdict) meta.push(["AI check", `${AI_WORD[row.aiVerdict]}${row.aiConfidence != null ? ` · confidence ${row.aiConfidence}%` : ""}${row.aiVerifiedOn ? ` · checked ${formatDay(row.aiVerifiedOn)}` : ""}`]);
  if (row.aiRationale) meta.push(["AI reason", row.aiRationale]);
  return meta;
}

// The bond entry of a holding: its terms and payout calendar; undefined for anything that is not a bond.
const bondOf = (bonds: Bond[], holding: Holding | null) =>
  holding === null ? undefined : bonds.find((bond) => bond.accountId === holding.accountId && bond.instrumentId === holding.instrumentId);

// A holding is one row (name, value, gain, quantity at price); tapping it opens the rest. A holding entered by hand can be removed there.
function Row({ holding, bond, block, showBlock, onEdit, onRemove }: { holding: Holding; bond?: Bond; block?: OrderBlockBoardRow; showBlock: boolean; onEdit?: (holding: Holding) => void; onRemove?: (holding: Holding) => void }) {
  const unit = bond ? (holding.quantity === 1 ? "bond" : "bonds") : UNIT_LABELS[holding.unit] ?? holding.unit;
  const quantity = `${maskFigure(QUANTITY_FORMAT.format(holding.quantity))} ${unit}`;
  const priced = holding.price === null ? quantity : `${quantity} × ${formatMoney(holding.price, holding.currency)}`;
  const staleDays = staleUnitsDays(holding);
  // A fund is kept by its ISIN as the symbol; its name leads, the ISIN is in the details.
  const fundTitle = holding.assetClass === "indian_mutual_fund" && holding.name !== "" && holding.name !== holding.symbol;
  const title = fundTitle ? holding.name : holding.symbol;
  const meta: Array<[string, string]> = [
    ["Invested", formatMoney(holding.investedValue, holding.currency)],
    ["Average price", formatMoney(holding.averagePrice, holding.currency)],
    ["Account", `${holding.accountName} · ${holding.bankName}`],
    ["Price", holding.price === null ? "No price yet" : [holding.priceSource, formatStamp(holding.priceAsOf)].filter(Boolean).join(" · ")],
  ];
  if (holding.brokerClose !== null) meta.push(["Previous close", formatMoney(holding.brokerClose, holding.currency)]);
  if (holding.brokerPnl !== null) {
    meta.push([
      "Angel One P&L",
      signed(holding.brokerPnl, holding.currency) + (holding.brokerPnlPercent !== null ? ` (${PERCENT_FORMAT.format(holding.brokerPnlPercent)}%)` : ""),
    ]);
  }
  if (holding.t1Quantity) meta.push(["In T1", maskFigure(QUANTITY_FORMAT.format(holding.t1Quantity))]);
  if (holding.collateralQuantity) {
    meta.push(["Pledged", maskFigure(QUANTITY_FORMAT.format(holding.collateralQuantity)) + (holding.haircut !== null ? ` · haircut ${QUANTITY_FORMAT.format(holding.haircut)}%` : "")]);
  }
  if (holding.isin) meta.push(["ISIN", holding.isin]);
  if (holding.product) meta.push(["Product", holding.product]);
  if (holding.holdingAsOf) meta.push(["Held as of", formatStamp(holding.holdingAsOf) + (staleDays !== null ? ` · units ${staleDays} days old` : "")]);
  if (showBlock) meta.push(...blockMeta(block));
  const terms = bond?.terms ?? null;
  if (bond && terms) {
    meta.push(["Coupon", couponLine(terms)]);
    meta.push(["Face value", formatMoney(terms.faceValue, holding.currency)]);
    if (bond.nextPayoutOn) meta.push(["Next payout", `${formatMoney(bond.nextPayoutAmount, holding.currency)} on ${formatDay(bond.nextPayoutOn)}`]);
    meta.push(["Matures", formatDay(terms.maturityDate)]);
    if (bond.boughtOn) meta.push(["Bought on", formatDay(bond.boughtOn)]);
    if (terms.rating) meta.push(["Rating", [terms.rating, terms.ratingAgency].filter(Boolean).join(" · ")]);
    if (terms.secured !== null) meta.push(["Secured", terms.secured ? "Yes" : "No"]);
  } else if (bond) {
    meta.push(["Bond terms", "Not entered yet"]);
  }
  return (
    <details className={styles.holding}>
      <summary className={styles.summary}>
        <span className={styles.lead}><Mono name={title} /></span>
        <span className={styles.text}>
          <span className={styles.top}>
            <span className={styles.names}>
              <span className={styles.titleLine}>
                <b>{title}</b>
                <AdvisorBadge decision={holding.advisorDecision} at={holding.advisorAt} />
              </span>
              {!fundTitle && holding.name !== holding.symbol ? <small className={styles.nameLine}>{holding.name}</small> : null}
            </span>
            <span className={styles.side}>
              <b className={styles.value}>{formatMoney(holding.currentValue, holding.currency)}</b>
              <small>{holding.price === null ? "No price yet" : <Gain gain={holding.gain} percent={holding.gainPercent} currency={holding.currency} />}</small>
            </span>
          </span>
          <small>{priced}</small>
          {staleDays !== null ? <small className={styles.gain} data-tone="neg">Units {staleDays} days old. Import a newer statement.</small> : null}
          {showBlock ? <BlockLine row={block} /> : null}
          {bond && terms && bond.nextPayoutOn ? <small>Pays {formatMoney(bond.nextPayoutAmount, holding.currency)} on {formatDay(bond.nextPayoutOn)} · matures {formatDay(terms.maturityDate)}</small> : null}
        </span>
        <span className={styles.chevron}><ChevronIcon /></span>
      </summary>
      <div className={styles.more}>
        <Details columns items={meta.map(([label, value]) => ({ label, value }))} />
        {bond && terms ? <BondPayoutList payouts={bond.payouts} currency={holding.currency} /> : null}
        {onEdit ? (
          <div className={styles.adds}>
            <Button small onClick={() => onEdit(holding)}>{bond ? "Update the bond, its terms or price" : "Update quantity or price"}</Button>
            {onRemove && holding.priceSource === "manual" ? <Button small look="danger" onClick={() => onRemove(holding)}>Delete</Button> : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}

interface Group {
  key: string;
  label: string;
  holdings: Holding[];
  currency: string | null;
  value: number | null;
  gain: number | null;
  percent: number | null;
}

// One group per asset class, largest first. A group adds up only when every holding in it has the same currency.
function groupHoldings(holdings: Holding[]): Group[] {
  const byClass = new Map<string, Holding[]>();
  holdings.forEach((holding) => byClass.set(classOf(holding), [...(byClass.get(classOf(holding)) ?? []), holding]));
  const groups = Array.from(byClass, ([key, list]): Group => {
    const sameCurrency = list.every((holding) => holding.currency === list[0].currency);
    const valued = list.filter((holding) => holding.currentValue !== null);
    const gained = list.filter((holding) => holding.gain !== null && holding.investedValue);
    const gain = gained.reduce((sum, holding) => sum + (holding.gain ?? 0), 0);
    const invested = gained.reduce((sum, holding) => sum + (holding.investedValue ?? 0), 0);
    return {
      key,
      label: ASSET_LABELS[key] ?? key,
      holdings: list,
      currency: sameCurrency ? list[0].currency : null,
      value: sameCurrency && valued.length > 0 ? valued.reduce((sum, holding) => sum + (holding.currentValue ?? 0), 0) : null,
      gain: sameCurrency && gained.length > 0 ? gain : null,
      percent: sameCurrency && invested > 0 ? (gain / invested) * 100 : null,
    };
  });
  return groups.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
}

// A kind of holding as the screen lists it: an asset class, or the deposits.
interface Kind {
  key: string;
  label: string;
  value: number | null;
  currency: string | null;
  count: number;
  gain: number | null;
  percent: number | null;
}

// The rupee kinds first, largest first, then any kind held in another currency.
function kindsOf(groups: Group[], deposits: Account[], depositValue: number): Kind[] {
  const kinds: Kind[] = groups.map((group) => ({ key: group.key, label: group.label, value: group.value, currency: group.currency, count: group.holdings.length, gain: group.gain, percent: group.percent }));
  if (deposits.length > 0) kinds.push({ key: "deposit", label: ASSET_LABELS.deposit, value: depositValue, currency: "INR", count: deposits.length, gain: null, percent: null });
  const rupee = (kind: Kind) => (kind.currency === "INR" ? 1 : 0);
  return kinds.sort((a, b) => rupee(b) - rupee(a) || (b.value ?? 0) - (a.value ?? 0));
}

const countOf = (kind: Kind) => `${kind.count} ${kind.key === "deposit" ? (kind.count === 1 ? "deposit" : "deposits") : kind.count === 1 ? "holding" : "holdings"}`;

// Each kind's share of the rupee holdings and deposits as a bar; a kind in another currency is listed without one.
function ByKind({ kinds }: { kinds: Kind[] }) {
  const masked = isMoneyMasked();
  const rupeeTotal = kinds.reduce((sum, kind) => sum + (kind.currency === "INR" ? Math.max(kind.value ?? 0, 0) : 0), 0);
  const rows = kinds.map((kind): BarRow => {
    const share = kind.currency === "INR" && (kind.value ?? 0) > 0 ? ((kind.value ?? 0) / rupeeTotal) * 100 : null;
    const other = kind.currency === null ? " · more than one currency" : kind.currency !== "INR" ? ` · in ${kind.currency}, not in the shares` : "";
    return {
      key: kind.key,
      title: kind.label,
      value: kind.value !== null && kind.currency ? formatMoney(kind.value, kind.currency) : "—",
      valueNote: share === null ? undefined : `${masked ? "••" : share.toFixed(0)}%`,
      bar: masked ? null : share,
      barLabel: `${kind.label}: ${(share ?? 0).toFixed(0)}% of your rupee holdings`,
      sub: (
        <>
          {countOf(kind)}
          {kind.gain !== null && kind.percent !== null ? <> · <span className={styles.gain} data-tone={toneOf(kind.gain)}>{PERCENT_FORMAT.format(kind.percent)}%</span></> : null}
          {other}
        </>
      ),
    };
  });
  return (
    <Panel title="By kind" hint="Each kind's share of your rupee holdings and deposits, with its gain on what you paid.">
      <BarRows rows={rows} label="Holdings by kind" />
    </Panel>
  );
}

// An investment account valued by its balance, not by holdings (a fixed deposit): it sits under its bank on Banks and is an investment here.
const isDeposit = (account: Account) => account.category === "INVESTMENT" && account.currency === "INR";

// Admin only: add an investment account, add a holding by hand, or correct one. Loads the accounts a holding can be added to (the BSS refuses anyone else).
function AdminTools({ adding, setAdding, editing, bond, onClose, onChanged }: { adding: "investment" | "holding" | null; setAdding: (value: "investment" | "holding" | null) => void; editing: Holding | null; bond?: Bond; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const accounts = data?.investmentAccounts ?? [];
  const changed = () => {
    reload();
    onChanged();
  };
  return (
    <>
      <AddAccountForm kind="investment" open={adding === "investment"} onOpenChange={(value) => setAdding(value ? "investment" : null)} onSaved={changed} />
      {adding === "holding" && accounts.length === 0 ? <p className={styles.note}>Add an investment account first.</p> : null}
      {editing === null ? <HoldingForm accounts={accounts} open={adding === "holding" && accounts.length > 0} onOpenChange={(value) => setAdding(value ? "holding" : null)} onSaved={changed} /> : <HoldingForm key={editing.instrumentId} accounts={accounts} holding={editing} bond={bond} onSaved={changed} onClose={onClose} />}
    </>
  );
}

// Every active holding with its price, value and gain, one kind at a time; the totals add up the priced rupee holdings.
export default function InvestmentsPanel({ canAdd = false }: { canAdd?: boolean }) {
  const { data, loading, error, reload } = useApi<Investments>(ENDPOINTS.investments.list);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [removing, setRemoving] = useState<Holding | null>(null);
  const [adding, setAdding] = useState<"investment" | "holding" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetched, setFetched] = useState<BrokerFetchRow[] | null>(null);
  const [fetchError, setFetchError] = useState("");
  // The terms and payout calendars of the bonds held; the page shows the holdings without them until this answers.
  const bondRead = useApi<BondList>(ENDPOINTS.investments.bondList);
  const bonds = bondRead.data?.bonds ?? [];
  // The latest Order Block scan of every share, shown on each Indian stock; the holdings show without it until this answers.
  const board = useApi<OrderBlockBoard>(ENDPOINTS.orderBlocks.board);
  const blocks = new Map((board.data?.rows ?? []).map((row) => [row.symbol.toUpperCase(), row] as const));
  // The deposits and the net worth totals come from the accounts read the other screens use; while it loads the page shows the holdings alone.
  const accounts = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const changed = () => {
    reload();
    bondRead.reload();
    accounts.reload();
  };
  // One call: the server fetches every connected broker, then the lists are read again.
  const fetchBrokers = async () => {
    setFetching(true);
    setFetchError("");
    setFetched(null);
    const result = await apiPost<BrokerFetchAll>(ENDPOINTS.broker.fetchAll, {});
    setFetching(false);
    if (!result.ok) {
      setFetchError(result.error);
      return;
    }
    setFetched((result.data?.brokers ?? []).filter((row) => row.state !== "not_connected"));
    changed();
  };
  const deposits = (accounts.data?.banks ?? []).flatMap((bank) => bank.accounts).filter(isDeposit);
  const depositValue = deposits.reduce((sum, account) => sum + (account.balance ?? 0), 0);

  if (loading && !data) return <StateMessage kind="loading" text="Loading your investments…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Investments could not be loaded."} onRetry={reload} />;

  const groups = groupHoldings(data.holdings);
  const kinds = kindsOf(groups, deposits, depositValue);
  const current = kinds.find((kind) => kind.key === picked) ?? kinds[0];
  const group = current ? groups.find((item) => item.key === current.key) : undefined;
  const summary = [
    `${data.holdingCount} ${data.holdingCount === 1 ? "holding" : "holdings"}`,
    data.unpricedCount > 0 ? `${data.unpricedCount} without a price` : "",
    deposits.length > 0 ? `${deposits.length} ${deposits.length === 1 ? "deposit" : "deposits"}` : "",
  ].filter(Boolean).join(" · ");
  const stats: StatItem[] = [
    { label: "Value now", value: formatMoney(data.currentValue + depositValue), sub: deposits.length > 0 ? "Priced holdings and deposits" : "All priced holdings" },
    {
      label: "Invested (where known)",
      value: formatMoney(data.invested + depositValue),
      sub: deposits.length > 0 ? `Holdings ${formatMoney(data.invested)} · deposits ${formatMoney(depositValue)}` : "What you paid, where the buy price is known",
    },
    { label: "Gain", value: signed(data.gain, "INR"), tone: toneOf(data.gain), sub: data.gainPercent !== null ? `${PERCENT_FORMAT.format(data.gainPercent)}% on what you paid` : undefined },
    ...(data.brokerCash ?? []).map((row): StatItem => ({
      key: row.accountId,
      label: `Cash in ${row.broker} (estimate)`,
      value: formatMoney(row.amount),
      sub: row.asOf ? `Last changed ${formatStamp(row.asOf)}. May include margin; not in net worth.` : undefined,
    })),
  ];

  return (
    <Stack>
      <PageHead title="Investments" sub={summary}>
        <nav className={styles.tools} aria-label="Investment tools">
          <button type="button" className={styles.tool} onClick={fetchBrokers} disabled={fetching} title="Fetch the holdings of every connected broker now">
            <span className={styles.toolIcon}><RefreshIcon /></span>
            <span className={styles.toolName}>{fetching ? "Fetching…" : "Fetch brokers"}</span>
          </button>
          <Link href={ROUTES.priceHistory} className={styles.tool} title="How many days of closes are stored for each stock">
            <span className={styles.toolIcon}><HistoryIcon /></span>
            <span className={styles.toolName}>Price history</span>
          </Link>
          <Link href={ROUTES.stockAdvisor} className={styles.tool} title="Run an AI debate on a stock you hold">
            <span className={styles.toolIcon}><AdvisorIcon /></span>
            <span className={styles.toolName}>Stock Advisor</span>
          </Link>
        </nav>
      </PageHead>
      <StatRow items={stats} />
      <RefreshBar fetchedAt={data.fetchedAt} stale={data.stale} endpoint={ENDPOINTS.investments.refresh} reload={reload} />
      <div className={styles.fetched} role="status" aria-live="polite">
        {fetchError ? <Notice tone="neg">{fetchError}</Notice> : null}
        {fetched?.length === 0 ? <Notice tone="info">No broker is connected yet. Add one in Connections.</Notice> : null}
        {fetched?.map((row) => (
          <Notice key={row.provider} tone={row.state === "failed" || row.state === "sign_in_needed" ? "neg" : "info"}>
            <b>{BROKER_NAMES[row.provider] ?? row.provider}</b>: {brokerResult(row)}
          </Notice>
        ))}
      </div>
      {kinds.length > 0 ? (
        <Grid split={accounts.data ? "left" : "even"}>
          {accounts.data ? <NetWorthTrend totals={accounts.data.totals} part="investment" /> : null}
          <ByKind kinds={kinds} />
        </Grid>
      ) : null}
      <Panel
        title="Holdings"
        hint="Pick a kind, then a holding for its details. Values are estimates from the latest saved prices."
        aside={
          canAdd ? (
            <span className={styles.adds}>
              <Button small onClick={() => setAdding((now) => (now === "investment" ? null : "investment"))} aria-expanded={adding === "investment"} title="Add investment account">
                <PlusIcon />Add account
              </Button>
              <Button small look="primary" onClick={() => setAdding((now) => (now === "holding" ? null : "holding"))} aria-expanded={adding === "holding"} title="Add holding">
                <PlusIcon />Add holding
              </Button>
            </span>
          ) : null
        }
      >
        {canAdd ? <AdminTools adding={adding} setAdding={setAdding} editing={editing} bond={bondOf(bonds, editing)} onClose={() => setEditing(null)} onChanged={changed} /> : null}
        {!current ? (
          <StateMessage kind="empty" text="No holdings yet. Connect Angel One in Connections, then fetch the holdings in To review > From Angel One." />
        ) : (
          <>
            <Seg label="Kind of holding" look="pills" options={kinds.map((kind) => ({ key: kind.key, label: kind.label, count: kind.count }))} value={current.key} onChange={setPicked} />
            {group ? (
              <div className={styles.holdings}>
                {group.holdings.map((holding) => <Row key={`${holding.accountId}-${holding.instrumentId}`} holding={holding} bond={bondOf(bonds, holding)} block={blockOf(blocks, holding)} showBlock={group.key === "in_stock"} onEdit={canAdd ? setEditing : undefined} onRemove={canAdd ? setRemoving : undefined} />)}
              </div>
            ) : (
              <RowList
                label={current.label}
                rows={deposits.map((account) => ({
                  key: account.id,
                  href: bankRoute(account.id),
                  lead: <Mono name={account.bankName} />,
                  title: account.accountName,
                  sub: [account.bankName, account.fdMaturityOn ? `matures ${formatDay(account.fdMaturityOn)}` : ""].filter(Boolean).join(" · "),
                  value: formatMoney(account.balance),
                  note: <BalanceBadge status={account.balanceStatus} />,
                }))}
              />
            )}
          </>
        )}
      </Panel>
      {canAdd ? <InvestmentsManage accounts={accounts.data?.investmentAccounts ?? []} holdings={data.holdings} removing={removing} onRemoveClosed={() => setRemoving(null)} onChanged={changed} /> : null}
      <StockListPanel />
    </Stack>
  );
}
