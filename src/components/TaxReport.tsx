"use client";

import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, humanKey } from "@/lib/format";
import type { TaxRegime, TaxSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import StateMessage from "./StateMessage";
import { defaultYear } from "./TaxPanel";
import TaxInvestments from "./TaxInvestments";
import styles from "./TaxPanel.module.css";

const csvCell = (value: string | number | null | undefined) => `"${String(value ?? "").replace(/"/g, '""')}"`;

function csvOf(data: TaxSummary): string {
  const rows: Array<Array<string | number | null>> = [["Tax report", data.label, `${data.fromDay} to ${data.toDay}`], [], ["Section", "Item", "Detail", "Amount"]];
  for (const line of data.incomeLines) rows.push(["Income found", line.label, `${line.count} credits${line.counted ? "" : ", not counted"}`, line.amount]);
  for (const r of [data.newRegime, data.oldRegime]) {
    const name = r.regime === "new" ? "New regime" : "Old regime";
    rows.push([name, "Income", "", r.grossIncome], [name, "Taxable income", "", r.taxableIncome], [name, "Tax for the year", "", r.totalTax], [name, "Still to pay (negative = refund)", "", r.payable]);
  }
  for (const h of data.investments?.holdings ?? []) rows.push(["Investments held", h.symbol, `${h.assetClass}; ${h.term ?? "unknown"}; invested ${h.investedValue ?? ""} ${h.accountCurrency}`, h.currentValue]);
  for (const h of data.investments?.closed ?? []) rows.push(["Closed this year", h.symbol, `${h.assetClass}; closed ${h.closedOn ?? ""}`, h.investedValue]);
  for (const f of data.investments?.flows ?? []) rows.push(["Money into investments", f.label, `${f.count} transactions`, f.amount]);
  const typed = data.inputs;
  for (const [key, value] of Object.entries(typed)) if (key !== "taxYear" && value !== null) rows.push(["Figures you entered", key, "", value as number]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function download(data: TaxSummary) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + csvOf(data)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `tax-report-${data.label}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function Summary({ result, better }: { result: TaxRegime; better: boolean }) {
  return (
    <li>
      <span className={styles.what}><b>{result.regime === "new" ? "New regime" : "Old regime"}{better ? " (better for you)" : ""}</b><small>Taxable income {formatMoney(result.taxableIncome)}</small></span>
      <span className={styles.amount}>{formatMoney(result.totalTax)}<small className={styles.muted}> {result.payable < 0 ? `refund ${formatMoney(-result.payable)}` : `to pay ${formatMoney(result.payable)}`}</small></span>
    </li>
  );
}

// A clean page of the whole tax picture for one tax year: Print or Save as PDF from the browser, or download the same figures as a CSV.
export default function TaxReport({ year }: { year: number | null }) {
  const { data, loading, error, reload } = useApi<TaxSummary>(ENDPOINTS.tax.summary, { taxYear: year ?? defaultYear() });
  if (loading && !data) return <StateMessage kind="loading" text="Preparing your report…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The report could not be loaded."} onRetry={reload} />;
  const typed = Object.entries(data.inputs).filter(([key, value]) => key !== "taxYear" && value !== null);

  return (
    <div className={styles.report}>
      <div className={styles.reportBar}>
        <button type="button" onClick={() => window.print()}>Print or save as PDF</button>
        <button type="button" onClick={() => download(data)}>Download CSV</button>
      </div>
      <h1>Tax report {data.label}</h1>
      <p className={styles.note}>{formatDay(data.fromDay)} to {formatDay(data.toDay)}. An estimate from your records, not a tax return: check it against Form 16 and AIS before filing.{!data.ratesVerified ? " The rates used have not yet been checked against the Finance Act." : ""}</p>
      <h2>Result</h2>
      <ul className={styles.income}>
        <Summary result={data.newRegime} better={data.betterRegime === "new"} />
        <Summary result={data.oldRegime} better={data.betterRegime === "old"} />
      </ul>
      <p className={styles.note}>Tax already paid (TDS and advance tax): {formatMoney(data.taxPaid)}.</p>
      <h2>Income found</h2>
      <ul className={styles.income}>
        {data.incomeLines.map((line) => (
          <li key={line.key} className={line.counted ? "" : styles.left}>
            <span className={styles.what}><b>{line.label}</b><small>{line.note}{line.count > 0 ? ` · ${line.count} credits` : ""}</small></span>
            <span className={styles.amount}>{formatMoney(line.amount)}</span>
          </li>
        ))}
      </ul>
      <h2>Investments</h2>
      {data.investments ? <TaxInvestments data={data.investments} taxYear={data.taxYear} /> : null}
      {typed.length > 0 ? (
        <>
          <h2>Figures you entered</h2>
          <ul className={styles.income}>
            {typed.map(([key, value]) => <li key={key}><span className={styles.what}><b>{humanKey(key)}</b></span><span className={styles.amount}>{formatMoney(value as number)}</span></li>)}
          </ul>
        </>
      ) : null}
    </div>
  );
}
