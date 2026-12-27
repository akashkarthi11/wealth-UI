"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { TaxHolding, TaxInvestments as Data } from "@/lib/types";

import Notice from "./Notice";
import styles from "./TaxPanel.module.css";

const CLASS_NAMES: Record<string, string> = {
  indian_equity: "Indian shares",
  indian_mutual_fund: "Mutual funds",
  us_equity: "US shares",
  bond: "Bonds",
  precious_metal: "Gold and silver",
};

// Only these classes have a short/long rule in the app (12 and 24 months); for the others the date is kept but no term is given.
const RULED = new Set(["indian_equity", "us_equity"]);

export const assetClassName = (key: string) => CLASS_NAMES[key] ?? key.replace(/_/g, " ");

const money = (value: number | null, currency: string) => (value === null ? "no price" : formatMoney(value, currency));
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

function termText(holding: TaxHolding): string {
  if (!RULED.has(holding.assetClass)) return "No short/long rule in the app for this kind";
  if (holding.term === "long") return `Long term${holding.longTermFrom ? ` since ${formatDay(holding.longTermFrom)}` : ""}`;
  if (holding.term === "short") return `Short term, long term from ${formatDay(holding.longTermFrom)}`;
  return "Enter the buy date to see short or long term";
}

function Row({ holding, taxYear, onSaved }: { holding: TaxHolding; taxYear: number; onSaved?: () => void }) {
  const [day, setDay] = useState(holding.boughtOn ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(value: string) {
    if (value === (holding.boughtOn ?? "") || busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost(ENDPOINTS.tax.saveHoldingDate, { taxYear, accountId: holding.accountId, instrumentId: holding.instrumentId, boughtOn: value });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved?.();
  }

  return (
    <li>
      <span className={styles.what}>
        <b>{holding.symbol}</b>
        <small>{assetClassName(holding.assetClass)} · {termText(holding)}</small>
        {onSaved ? (
          <label className={styles.buyDate}>
            Bought on
            <input type="date" value={day} max={today()} min="1990-01-01" disabled={busy} onChange={(event) => { setDay(event.target.value); void save(event.target.value); }} />
            {error ? <span role="alert">{error}</span> : null}
          </label>
        ) : holding.boughtOn ? <small>Bought {formatDay(holding.boughtOn)}</small> : null}
      </span>
      <span className={styles.amount}>
        {money(holding.currentValue, holding.currency)}
        <small className={styles.muted}> {holding.gain === null ? `invested ${money(holding.investedValue, holding.accountCurrency)}` : `${holding.gain >= 0 ? "+" : "−"}${formatMoney(Math.abs(holding.gain), holding.currency)}`}</small>
      </span>
    </li>
  );
}

// What the app knows about investments: bought, not yet sold, so nothing here is taxed until a sale. Give each share its buy date (when onSaved is passed) to see short or long term.
export default function TaxInvestments({ data, taxYear, onSaved }: { data: Data; taxYear: number; onSaved?: () => void }) {
  return (
    <>
      <p className={styles.note}>
        Invested {formatMoney(data.invested)}, worth {formatMoney(data.currentValue)} now, so {data.gain >= 0 ? "a gain" : "a loss"} of {formatMoney(Math.abs(data.gain))} that is <b>not taxed until you sell</b>.
        {data.foreignCount > 0 ? ` ${data.foreignCount} foreign holdings are listed but not added.` : ""}
        {data.unpricedCount > 0 ? ` ${data.unpricedCount} have no price yet.` : ""}
      </p>
      {data.unknownTermCount > 0 ? <Notice>{data.unknownTermCount} holdings have no buy date (or no rule) yet, so short or long term is not known. {onSaved ? "Pick the date each share was bought below; with several purchases, use the first one." : ""}</Notice> : null}
      <ul className={styles.income}>{data.holdings.map((holding) => <Row key={`${holding.accountId}-${holding.instrumentId}`} holding={holding} taxYear={taxYear} onSaved={onSaved} />)}</ul>
      {data.closed.length > 0 ? (
        <>
          <p className={styles.note}><b>Closed this tax year.</b> The sale price is not stored, so enter the gain or loss in Your figures.</p>
          <ul className={styles.income}>
            {data.closed.map((holding, index) => (
              <li key={`${holding.symbol}-c${index}`} className={styles.left}>
                <span className={styles.what}><b>{holding.symbol}</b><small>{assetClassName(holding.assetClass)} · closed {formatDay(holding.closedOn)}</small></span>
                <span className={styles.amount}>{holding.investedValue === null ? "" : `invested ${formatMoney(holding.investedValue, holding.accountCurrency)}`}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {data.flows.length > 0 ? (
        <>
          <p className={styles.note}><b>Money moved into investments this tax year.</b> Not income and not tax, shown so you can see where it went.</p>
          <ul className={styles.income}>
            {data.flows.map((flow) => (
              <li key={flow.label} className={styles.left}>
                <span className={styles.what}><b>{flow.label}</b><small>{flow.count} {flow.count === 1 ? "transaction" : "transactions"}</small></span>
                <span className={styles.amount}>{formatMoney(flow.amount)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
