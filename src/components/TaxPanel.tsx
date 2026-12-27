"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { TaxInputs, TaxRegime, TaxSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import { LinkButton } from "./Button";
import Chip from "./Chip";
import Facts, { Details, type Fact } from "./Facts";
import Grid from "./Grid";
import Notice from "./Notice";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Seg from "./Seg";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";
import TaxInvestments from "./TaxInvestments";
import styles from "./TaxPanel.module.css";

type Field = Exclude<keyof TaxInputs, "taxYear">;

interface Box {
  key: Field;
  label: string;
  hint?: string;
}

const SALARY: Box[] = [
  { key: "grossSalary", label: "Gross salary for the year", hint: "Before any cut, with bonus (Form 16 or payslips). Left empty, take-home pay is used." },
  { key: "tdsSalary", label: "Tax your employer already cut (TDS)" },
  { key: "professionalTax", label: "Professional tax", hint: "Old regime only" },
  { key: "hraExemption", label: "HRA exemption", hint: "Old regime only" },
  { key: "tdsOther", label: "Other TDS (interest, bonds)" },
  { key: "advanceTaxPaid", label: "Advance tax already paid" },
];

const GAINS: Box[] = [
  { key: "stcgEquity", label: "Shares and equity funds sold within a year", hint: "Short-term gain, 20%" },
  { key: "ltcgEquity", label: "Shares and equity funds sold after a year", hint: "Long-term gain, 12.5% above ₹1.25 lakh" },
  { key: "stcgOther", label: "Other assets sold within the holding time", hint: "Added to your income, taxed at your slab" },
  { key: "ltcgOther", label: "Other assets sold after the holding time", hint: "Long-term gain, 12.5%" },
];

const DEDUCTIONS: Box[] = [
  { key: "deduction80c", label: "80C (PPF, ELSS, EPF, LIC, school fees)", hint: "Up to ₹1,50,000" },
  { key: "deduction80d", label: "80D (health insurance)", hint: "Up to ₹1,00,000" },
  { key: "deduction80ccd1b", label: "80CCD(1B) (NPS)", hint: "Up to ₹50,000" },
  { key: "homeLoanInterest", label: "Home-loan interest", hint: "Up to ₹2,00,000" },
  { key: "deductionOther", label: "Other deductions (80TTA, 80G, ...)" },
];

const toText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

const regimeName = (regime: TaxRegime["regime"]) => (regime === "new" ? "New regime" : "Old regime");
const yearLabel = (year: number) => `${year}-${String((year + 1) % 100).padStart(2, "0")}`;

// How one regime gets from the income to the tax, line by line; a line that is zero is left out.
function regimeLines(result: TaxRegime, paid: number): Fact[] {
  const less = (label: string, amount: number): Fact[] => (amount > 0 ? [{ label, value: `− ${formatMoney(amount)}` }] : []);
  const plus = (label: string, amount: number): Fact[] => (amount > 0 ? [{ label, value: formatMoney(amount) }] : []);
  return [
    { label: "Income", value: formatMoney(result.grossIncome) },
    ...less("Standard deduction", result.standardDeduction),
    ...less("Exemptions", result.exemptions),
    ...less("Deductions", result.deductions),
    { label: "Taxable income", value: formatMoney(result.taxableIncome) },
    { label: "Tax on income", value: formatMoney(result.slabTax) },
    ...less("Rebate", result.rebate),
    ...plus("Tax on sale gains", result.gainsTax),
    ...plus("Surcharge", result.surcharge),
    { label: "Cess (4%)", value: formatMoney(result.cess) },
    ...less("Already paid", paid),
  ];
}

const payableFact = (result: TaxRegime): Fact =>
  result.payable < 0
    ? { label: "Refund due", value: formatMoney(-result.payable), tone: "pos" }
    : { label: "Still to pay", value: formatMoney(result.payable) };

function Regime({ result, better, paid }: { result: TaxRegime; better: boolean; paid: number }) {
  return (
    <Panel title={regimeName(result.regime)} aside={better ? <Chip tone="pos">Better for you</Chip> : undefined}>
      <div className={styles.regime}>
        <Facts items={[{ label: "Tax for the year", value: formatMoney(result.totalTax) }, payableFact(result)]} />
        <Details items={regimeLines(result, paid)} />
      </div>
    </Panel>
  );
}

function InputsForm({ summary, onSaved }: { summary: TaxSummary; onSaved: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const box of [...SALARY, ...GAINS, ...DEDUCTIONS]) next[box.key] = toText(summary.inputs[box.key]);
    setValues(next);
  }, [summary]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const body: Record<string, number | null> = { taxYear: summary.taxYear };
    for (const box of [...SALARY, ...GAINS, ...DEDUCTIONS]) {
      const text = (values[box.key] ?? "").trim();
      body[box.key] = text === "" ? null : Number(text);
    }
    const result = await apiPost<TaxSummary>(ENDPOINTS.tax.saveInputs, body);
    setBusy(false);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setMessage({ ok: true, text: "Saved." });
    onSaved();
  }

  const group = (title: string, boxes: Box[]) => (
    <fieldset className={styles.group}>
      <legend className={form.title}>{title}</legend>
      <div className={form.pair}>
        {boxes.map((box) => (
          <div key={box.key} className={form.row}>
            <label className={form.label} htmlFor={`tax-${box.key}`}>{box.label}</label>
            <input id={`tax-${box.key}`} className={form.input} type="text" inputMode="decimal" autoComplete="off" value={values[box.key] ?? ""}
              onChange={(event) => { setValues({ ...values, [box.key]: event.target.value.replace(/[^\d.]/g, "") }); setMessage(null); }} />
            {box.hint ? <small className={form.hint}>{box.hint}</small> : null}
          </div>
        ))}
      </div>
    </fieldset>
  );

  return (
    <form className={styles.form} onSubmit={save} noValidate>
      {group("Salary and tax paid", SALARY)}
      {group("Investments sold this year", GAINS)}
      {group("Deductions (old regime only)", DEDUCTIONS)}
      <div className={form.actions}>
        {message ? <span className={message.ok ? undefined : form.error} role="status">{message.text}</span> : <span />}
        <span className={form.buttons}>
          <button type="submit" className={form.primary} disabled={busy}>{busy ? "Saving…" : "Save and recalculate"}</button>
        </span>
      </div>
    </form>
  );
}

// The tax estimate of the signed-in user for one tax year, worked out from their transactions and the figures they type in.
export default function TaxPanel() {
  const [year, setYear] = useState<number | null>(null);
  const { data, loading, error, reload } = useApi<TaxSummary>(ENDPOINTS.tax.summary, { taxYear: year ?? defaultYear() });

  if (loading && !data) return <StateMessage kind="loading" text="Working out your tax…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The tax estimate could not be loaded."} onRetry={reload} />;

  const best = data.betterRegime === "new" ? data.newRegime : data.oldRegime;
  const other = data.betterRegime === "new" ? data.oldRegime : data.newRegime;
  const payable = payableFact(best);
  const gap = other.totalTax - best.totalTax;

  return (
    <Stack>
      <PageHead
        title={`Tax ${data.label}`}
        sub={`${formatDay(data.fromDay)} to ${formatDay(data.toDay)}. An estimate from your records, not a tax return: check it against Form 16 and AIS before filing.`}
      >
        <Seg label="Tax year" look="pills" options={data.years.map((one) => ({ key: String(one), label: yearLabel(one) }))} value={String(data.taxYear)} onChange={(key) => setYear(Number(key))} />
        <LinkButton href={`${ROUTES.tax}/report?year=${data.taxYear}`} newTab>Report</LinkButton>
      </PageHead>

      <StatRow
        items={[
          { label: "Tax for the year", value: formatMoney(best.totalTax), sub: `${regimeName(best.regime)}, the better one for you` },
          { label: "Already paid", value: formatMoney(data.taxPaid), sub: "TDS and advance tax" },
          { label: payable.label, value: payable.value, tone: payable.tone, sub: regimeName(best.regime) },
          { label: regimeName(other.regime), value: formatMoney(other.totalTax), sub: gap > 0 ? `${formatMoney(gap)} more tax` : "The same tax" },
        ]}
      />

      {!data.ratesVerified ? <Notice>Rates not yet checked: the slabs and rates used here have not been confirmed against the Finance Act, so treat the amounts as rough.</Notice> : null}
      {data.salaryEstimate ? <Notice>Salary is taken from your take-home credits. Enter your gross salary and the tax already cut below for the exact figure.</Notice> : null}

      <Grid split="even">
        <Regime result={data.newRegime} better={data.betterRegime === "new"} paid={data.taxPaid} />
        <Regime result={data.oldRegime} better={data.betterRegime === "old"} paid={data.taxPaid} />
      </Grid>

      <Grid split={data.advance.length > 0 ? "left" : "even"}>
        <Panel title="Income found in your transactions" hint="Credits of this tax year, by what they are.">
          <RowList
            label="Income found in your transactions"
            rows={data.incomeLines.map((line) => ({
              key: line.key,
              title: line.label,
              sub: `${line.note ?? ""}${line.note && line.count > 0 ? " · " : ""}${line.count > 0 ? `${line.count} ${line.count === 1 ? "credit" : "credits"}` : ""}`,
              value: formatMoney(line.amount),
              note: line.counted ? undefined : "Not counted",
            }))}
          />
          {data.unsortedCount > 0 ? (
            <div className={styles.under}>
              <Notice>
                {formatMoney(data.unsortedAmount)} in {data.unsortedCount} bank credits has no category yet and is not counted.{" "}
                <Link href={ROUTES.transactions}>Sort them in Transactions</Link>
              </Notice>
            </div>
          ) : null}
        </Panel>

        {data.advance.length > 0 ? (
          <Panel title="Advance tax" hint="Your tax after TDS is ₹10,000 or more, so it is paid in parts by these dates.">
            <RowList
              label="Advance tax dates"
              rows={data.advance.map((step) => ({
                key: step.dueOn,
                title: `By ${formatDay(step.dueOn)}`,
                sub: `${step.percent}% of the year's tax in total`,
                value: formatMoney(step.amount),
                note: step.passed ? "Date passed" : undefined,
              }))}
            />
          </Panel>
        ) : null}
      </Grid>

      <Panel title="Your investments" hint="Everything the app knows: bought, not yet sold.">
        {data.investments ? <TaxInvestments data={data.investments} taxYear={data.taxYear} onSaved={reload} /> : <p className={styles.note}>The investments could not be loaded yet.</p>}
      </Panel>

      <Panel title="Your figures" hint="What the app cannot see. Amounts are for the whole tax year, in rupees; leave a box empty if it does not apply.">
        <InputsForm summary={data} onSaved={reload} />
      </Panel>
    </Stack>
  );
}

// The tax year that started in April of this (Indian) year or the one before.
export function defaultYear(): number {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000);
  return now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}
