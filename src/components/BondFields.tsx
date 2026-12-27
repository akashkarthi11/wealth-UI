"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { Bond, BondLookup, BondPayout, BondTerms } from "@/lib/types";

import form from "./AddAccountForm.module.css";
import styles from "./BondFields.module.css";

// How often a bond pays its interest: the stored word and how the form says it.
export const BOND_FREQUENCIES: Array<[string, string]> = [
  ["monthly", "Every month"],
  ["quarterly", "Every 3 months"],
  ["half_yearly", "Every 6 months"],
  ["yearly", "Once a year"],
  ["on_maturity", "At maturity"],
];
const FREQUENCY_LABEL: Record<string, string> = Object.fromEntries(BOND_FREQUENCIES.map(([value, label]) => [value, label.toLowerCase()]));
const SHOWN_PAYOUTS = 6;
const QUERY_MIN = 3;

// The bond part of the form as the owner types it; every field is text until it is saved.
export interface BondDraft {
  isin: string;
  faceValue: string;
  couponPercent: string;
  payoutFrequency: string;
  // The day of the month interest is paid, as typed; empty: same day as the maturity date.
  payoutDay: string;
  maturityDate: string;
  boughtOn: string;
  issueDate: string;
  repayment: string;
  // The parts of the principal when it is repaid in parts: a day and a percent, both as typed.
  parts: Array<{ dueOn: string; percent: string }>;
  secured: string;
  rating: string;
  ratingAgency: string;
  // Not on the form: kept as looked up or as saved before.
  issuer: string;
  couponType: string;
  dayCount: string;
  seniority: string;
  sourceUrls: string[];
}

const text = (value: string | number | null | undefined) => (value === null || value === undefined ? "" : String(value));

// The draft a form starts from: empty for a new bond, the saved terms for one that has them. Only what the lookup found is taken over when it fills a draft.
export function bondDraft(terms?: BondTerms | null, boughtOn?: string | null, base?: BondDraft): BondDraft {
  const keep = (found: string, before: string | undefined, fallback = "") => found || before || fallback;
  return {
    isin: keep(text(terms?.isin), base?.isin),
    faceValue: keep(text(terms?.faceValue), base?.faceValue),
    couponPercent: keep(text(terms?.couponPercent), base?.couponPercent),
    payoutFrequency: keep(text(terms?.payoutFrequency), base?.payoutFrequency, "quarterly"),
    payoutDay: keep(text(terms?.payoutDay), base?.payoutDay),
    maturityDate: keep(text(terms?.maturityDate), base?.maturityDate),
    boughtOn: keep(text(boughtOn), base?.boughtOn),
    issueDate: keep(text(terms?.issueDate), base?.issueDate),
    repayment: keep(text(terms?.repayment), base?.repayment, "at_maturity"),
    parts: terms?.parts?.length ? terms.parts.map((part) => ({ dueOn: part.dueOn, percent: text(part.percent) })) : base?.parts ?? [],
    secured: terms?.secured === true ? "yes" : terms?.secured === false ? "no" : base?.secured ?? "",
    rating: keep(text(terms?.rating), base?.rating),
    ratingAgency: keep(text(terms?.ratingAgency), base?.ratingAgency),
    issuer: keep(text(terms?.issuer), base?.issuer),
    couponType: keep(text(terms?.couponType), base?.couponType, "fixed"),
    dayCount: keep(text(terms?.dayCount), base?.dayCount, "actual_actual"),
    seniority: keep(text(terms?.seniority), base?.seniority),
    sourceUrls: terms?.sourceUrls?.length ? terms.sourceUrls : base?.sourceUrls ?? [],
  };
}

// The same share for every part: 100 divided by the number of parts, the last one taking the rounding so that they make exactly 100.
export function splitEqually<T extends { percent: string }>(parts: T[]): T[] {
  const each = Math.round((100 / parts.length) * 10000) / 10000;
  return parts.map((part, index) => ({ ...part, percent: String(index === parts.length - 1 ? Math.round((100 - each * (parts.length - 1)) * 10000) / 10000 : each) }));
}

// The parts as they are sent and totalled: rows with something typed; when no percent is typed at all, the parts split equally.
export function shownParts(parts: Array<{ dueOn: string; percent: string }>) {
  const used = parts.filter((part) => part.dueOn !== "" || part.percent !== "");
  return used.length > 0 && used.every((part) => part.percent === "") ? splitEqually(used) : used;
}

// The body of a bond save or preview: the holding as the holding form builds it, plus the purchase day and the terms.
export function bondBody(holding: Record<string, unknown>, draft: BondDraft, previewOnly: boolean) {
  const number = (value: string) => (value === "" ? undefined : Number(value));
  return {
    holding,
    boughtOn: draft.boughtOn || undefined,
    previewOnly,
    terms: {
      isin: draft.isin.trim() || undefined,
      issuer: draft.issuer || undefined,
      faceValue: number(draft.faceValue),
      couponPercent: number(draft.couponPercent),
      couponType: draft.couponType,
      payoutFrequency: draft.payoutFrequency,
      payoutDay: draft.payoutFrequency === "on_maturity" ? undefined : number(draft.payoutDay),
      dayCount: draft.dayCount,
      issueDate: draft.issueDate || undefined,
      maturityDate: draft.maturityDate || undefined,
      repayment: draft.repayment,
      parts: draft.repayment === "in_parts" ? shownParts(draft.parts).map((part) => ({ dueOn: part.dueOn, percent: number(part.percent) })) : [],
      secured: draft.secured === "" ? undefined : draft.secured === "yes",
      seniority: draft.seniority || undefined,
      rating: draft.rating.trim() || undefined,
      ratingAgency: draft.ratingAgency.trim() || undefined,
      sourceUrls: draft.sourceUrls,
    },
  };
}

export const bondReady = (draft: BondDraft) => Number(draft.faceValue) > 0 && draft.couponPercent !== "" && draft.payoutFrequency !== "" && draft.maturityDate !== "";

// "9.75% a year, paid every 3 months".
export const couponLine = (terms: BondTerms) =>
  terms.couponType === "zero" ? "No interest (zero coupon)" : `${text(terms.couponPercent)}% a year, paid ${FREQUENCY_LABEL[terms.payoutFrequency ?? ""] ?? "as set"}`;

// The payouts still to come, a few lines and a count of the rest. Amounts are before tax.
export function BondPayoutList({ payouts, currency }: { payouts: BondPayout[]; currency: string }) {
  const today = new Date().toISOString().slice(0, 10);
  const coming = payouts.filter((payout) => payout.status === "expected" && payout.dueOn >= today);
  if (coming.length === 0) return <p className={form.hint}>No payout is expected from today on.</p>;
  const interest = coming.filter((payout) => payout.kind === "interest").reduce((sum, payout) => sum + payout.expectedAmount, 0);
  return (
    <div className={styles.payouts}>
      <p className={form.hint}>
        {coming.length} {coming.length === 1 ? "payout" : "payouts"} to come, {formatMoney(interest, currency)} of interest in all, before tax.
      </p>
      <ul className={styles.payoutList}>
        {coming.slice(0, SHOWN_PAYOUTS).map((payout) => (
          <li key={`${payout.dueOn}-${payout.kind}`}>
            <span>{formatDay(payout.dueOn)}</span>
            <span className={styles.kind}>{payout.kind === "principal" ? "Principal back" : "Interest"}</span>
            <b>{formatMoney(payout.expectedAmount, currency)}</b>
          </li>
        ))}
      </ul>
      {coming.length > SHOWN_PAYOUTS ? <p className={form.hint}>… and {coming.length - SHOWN_PAYOUTS} more, the last on {formatDay(coming[coming.length - 1].dueOn)}.</p> : null}
    </div>
  );
}

interface Props {
  draft: BondDraft;
  onChange: (draft: BondDraft) => void;
  // The holding's name: what the lookup searches when no ISIN is typed.
  name: string;
  // Called with the issuer the lookup found when the name is still empty.
  onName?: (name: string) => void;
  // The holding part of a save body, for the payout preview.
  holding: Record<string, unknown>;
  currency: string;
}

// The bond part of the holding form: its ISIN with a web lookup, the terms that drive the payouts, and a preview of the payout calendar. Nothing is saved from here.
export default function BondFields({ draft, onChange, name, onName, holding, currency }: Props) {
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<BondLookup | null>(null);
  const [findError, setFindError] = useState("");
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState<Bond | null>(null);
  const [previewError, setPreviewError] = useState("");
  const query = draft.isin.trim() || name.trim();
  const set = (patch: Partial<BondDraft>) => {
    setPreview(null);
    onChange({ ...draft, ...patch });
  };
  const digits = (value: string) => value.replace(/[^\d.]/g, "");
  const setPart = (index: number, patch: Partial<BondDraft["parts"][number]>) => set({ parts: draft.parts.map((part, at) => (at === index ? { ...part, ...patch } : part)) });
  const partsTotal = shownParts(draft.parts).reduce((sum, part) => sum + (Number(part.percent) || 0), 0);
  const splitAuto = draft.parts.length > 0 && draft.parts.every((part) => part.percent === "");

  async function find() {
    if (finding || query.length < QUERY_MIN) return;
    setFinding(true);
    setFindError("");
    setFound(null);
    const result = await apiPost<BondLookup>(ENDPOINTS.investments.bondLookup, { query });
    setFinding(false);
    if (!result.ok || !result.data) {
      setFindError(result.error);
      return;
    }
    setFound(result.data);
    if (result.data.found && result.data.terms) {
      setPreview(null);
      onChange(bondDraft(result.data.terms, draft.boughtOn, draft));
      if (onName && name.trim() === "" && result.data.terms.issuer) onName(result.data.terms.issuer);
    }
  }

  async function workOut() {
    if (working) return;
    setWorking(true);
    setPreviewError("");
    const result = await apiPost<Bond>(ENDPOINTS.investments.bondSave, bondBody(holding, draft, true));
    setWorking(false);
    if (!result.ok || !result.data) {
      setPreview(null);
      setPreviewError(result.error);
      return;
    }
    setPreview(result.data);
  }

  const read = found?.sources.filter((source) => source.terms !== null) ?? [];
  return (
    <>
      <div className={form.row}>
        <label className={form.label} htmlFor="bond-isin">ISIN (12 characters, on the contract note)</label>
        <div className={styles.find}>
          <input id="bond-isin" className={form.input} type="text" autoComplete="off" autoCapitalize="characters" maxLength={12} placeholder="INE…" value={draft.isin} onChange={(event) => set({ isin: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} />
          <button type="button" className={form.secondary} onClick={find} disabled={finding || query.length < QUERY_MIN}>{finding ? "Searching…" : "Find details"}</button>
        </div>
        <p className={form.hint}>Find details searches the web for this ISIN (or the name) and fills the fields below. Check every value before you save.</p>
      </div>
      {findError ? <p className={form.error} role="alert">{findError}</p> : null}
      {found ? (
        <div className={styles.found} role="status">
          {found.found ? <p>Filled from {read.length} {read.length === 1 ? "page" : "pages"}. Check each value against your contract note.</p> : <p>{found.note ?? "Nothing was found. Type the terms by hand."}</p>}
          {found.unconfirmed.length > 0 ? <p className={styles.caution}>Only one page gives: {found.unconfirmed.join(", ")}.</p> : null}
          {found.disagreements.map((line) => <p key={line} className={styles.caution}>The pages differ. {line}.</p>)}
          {read.length > 0 ? (
            <ul className={styles.sources}>
              {read.map((source) => (
                <li key={source.url || source.title}>{source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title || source.url}</a> : source.title}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-face">Face value of one bond ({currency})</label>
          <input id="bond-face" className={form.input} type="text" inputMode="decimal" autoComplete="off" value={draft.faceValue} onChange={(event) => set({ faceValue: digits(event.target.value) })} />
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-coupon">Coupon rate (% a year)</label>
          <input id="bond-coupon" className={form.input} type="text" inputMode="decimal" autoComplete="off" value={draft.couponPercent} onChange={(event) => set({ couponPercent: digits(event.target.value) })} />
        </div>
      </div>
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-frequency">Interest is paid</label>
          <select id="bond-frequency" className={form.input} value={draft.payoutFrequency} onChange={(event) => set({ payoutFrequency: event.target.value })}>
            {BOND_FREQUENCIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-maturity">Maturity date</label>
          <input id="bond-maturity" className={form.input} type="date" value={draft.maturityDate} onChange={(event) => set({ maturityDate: event.target.value })} />
        </div>
      </div>
      {draft.payoutFrequency !== "on_maturity" && draft.couponType !== "zero" ? (
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-payday">Interest day of the month (optional)</label>
          <input id="bond-payday" className={form.input} type="text" inputMode="numeric" autoComplete="off" maxLength={2} placeholder="for example 1" value={draft.payoutDay} onChange={(event) => set({ payoutDay: digits(event.target.value).replace(/\./g, "") })} />
          <p className={form.hint}>Open your broker&apos;s payout list. If the interest always comes on the same day, such as the 1st, type that day. Empty: the same day as the maturity date.</p>
        </div>
      ) : null}
      <div className={form.pair}>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-bought">Bought on (empty: today)</label>
          <input id="bond-bought" className={form.input} type="date" max={new Date().toISOString().slice(0, 10)} value={draft.boughtOn} onChange={(event) => set({ boughtOn: event.target.value })} />
        </div>
        <div className={form.row}>
          <label className={form.label} htmlFor="bond-repayment">Principal is repaid</label>
          <select id="bond-repayment" className={form.input} value={draft.repayment} onChange={(event) => set({ repayment: event.target.value })}>
            <option value="at_maturity">All at maturity</option>
            <option value="in_parts">In parts before maturity</option>
          </select>
        </div>
      </div>
      {draft.repayment === "in_parts" ? (
        <div className={form.row}>
          <span className={form.label}>The parts of the principal</span>
          <div className={styles.parts}>
            {draft.parts.map((part, index) => (
              <div className={styles.part} key={index}>
                <input className={form.input} type="date" aria-label={`Part ${index + 1} date`} value={part.dueOn} onChange={(event) => setPart(index, { dueOn: event.target.value })} />
                <input className={form.input} type="text" inputMode="decimal" autoComplete="off" aria-label={`Part ${index + 1} percent of the face value`} placeholder="% (empty: equal)" value={part.percent} onChange={(event) => setPart(index, { percent: digits(event.target.value) })} />
                <button type="button" className={form.secondary} onClick={() => set({ parts: draft.parts.filter((_, at) => at !== index) })}>Remove</button>
              </div>
            ))}
            <div>
              <button type="button" className={form.secondary} onClick={() => set({ parts: [...draft.parts, { dueOn: "", percent: "" }] })}>Add a date</button>
              {draft.parts.length > 1 ? <button type="button" className={form.secondary} onClick={() => set({ parts: splitEqually(draft.parts) })}>Split equally</button> : null}
            </div>
            {draft.parts.length > 0 ? <p className={`${styles.total} ${Math.abs(partsTotal - 100) > 0.01 ? styles.totalBad : ""}`}>{splitAuto ? `The total is split equally over ${draft.parts.length} ${draft.parts.length === 1 ? "date" : "dates"}: ${Number((100 / draft.parts.length).toFixed(4))}% each.` : `Together ${Number(partsTotal.toFixed(4))}% of the face value${Math.abs(partsTotal - 100) > 0.01 ? "; they must make 100%." : "."}`}</p> : null}
          </div>
          <p className={form.hint}>Add the dates the principal comes back. Leave the percent empty to split the total equally over the dates, or type each share. Interest is then paid on what is still owed.</p>
        </div>
      ) : null}
      <details className={styles.more}>
        <summary>More details (optional)</summary>
        <div className={form.pair}>
          <div className={form.row}>
            <label className={form.label} htmlFor="bond-issue">Issue date</label>
            <input id="bond-issue" className={form.input} type="date" value={draft.issueDate} onChange={(event) => set({ issueDate: event.target.value })} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor="bond-secured">Secured</label>
            <select id="bond-secured" className={form.input} value={draft.secured} onChange={(event) => set({ secured: event.target.value })}>
              <option value="">Not known</option>
              <option value="yes">Secured</option>
              <option value="no">Unsecured</option>
            </select>
          </div>
        </div>
        <div className={form.pair}>
          <div className={form.row}>
            <label className={form.label} htmlFor="bond-rating">Credit rating</label>
            <input id="bond-rating" className={form.input} type="text" autoComplete="off" maxLength={40} value={draft.rating} onChange={(event) => set({ rating: event.target.value })} />
          </div>
          <div className={form.row}>
            <label className={form.label} htmlFor="bond-agency">Rating agency</label>
            <input id="bond-agency" className={form.input} type="text" autoComplete="off" maxLength={60} value={draft.ratingAgency} onChange={(event) => set({ ratingAgency: event.target.value })} />
          </div>
        </div>
      </details>
      <div className={styles.previewBar}>
        <button type="button" className={form.secondary} onClick={workOut} disabled={working || !bondReady(draft)}>{working ? "Working out…" : "Show the payouts"}</button>
        <span className={form.hint}>Each interest date is counted back from the maturity date; the amount is face value × bonds × rate × days ÷ 365.</span>
      </div>
      {previewError ? <p className={form.error} role="alert">{previewError}</p> : null}
      {preview && preview.problems.length > 0 ? (
        <ul className={styles.problems} role="alert">
          {preview.problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      ) : null}
      {preview && preview.problems.length === 0 ? <BondPayoutList payouts={preview.payouts} currency={currency} /> : null}
      {preview && preview.problems.length === 0 ? <p className={form.hint}>Check the first payout against your broker: its date and amount. If they differ, change the coupon rate or the interest day above and show the payouts again.</p> : null}
      {draft.repayment === "in_parts" && draft.parts.length === 0 ? <p className={styles.caution}>No parts are entered, so no principal payout is listed. Press Find details, or add each part above.</p> : null}
      {draft.payoutFrequency === "on_maturity" && draft.couponType !== "zero" ? <p className={form.hint}>Interest paid at maturity is not worked out here: only the principal is listed.</p> : null}
    </>
  );
}
