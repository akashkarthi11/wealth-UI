"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { apiPost } from "@/lib/api";
import { useBackClose } from "@/lib/useBackClose";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import { exampleSentence, fdFigures, FD_PAYOUTS, FD_PAYOUT_WORD, FREQUENCIES, FREQUENCY_WORD, MONTHS, nextPay } from "@/lib/interest";
import type { InterestAccountResult, InterestSource, InterestView } from "@/lib/types";

import styles from "./InterestSheet.module.css";

const CASH = new Set(["savings", "current"]);
const MONTH_NAME = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const SHORT_DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MS = 86_400_000;

interface Choice {
  id: string;
  label: string;
  type: string;
}

interface Props {
  view: InterestView;
  // The account to start on: an account of the list that has no interest yet, or one that has (editing). Empty = choose in the sheet.
  accountId: string;
  onSaved: (result: InterestAccountResult) => void;
  onClose: () => void;
}

const label = (a: { bankName: string; accountName: string; maskedIdentifier: string | null }) => `${a.bankName} · ${a.accountName}${a.maskedIdentifier ? ` ••${a.maskedIdentifier}` : ""}`;

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className={styles.step}>
      <h4><span className={styles.num}>{n}</span>{title}</h4>
      {children}
    </section>
  );
}

// The sheet that sets up or changes the interest of one account, step by step. Choices are tiles with a small preview of what each one means; one sentence at the bottom follows the whole set-up.
// Saving writes only these settings: the interest itself is worked out every night.
export default function InterestForm({ view, accountId, onSaved, onClose }: Props) {
  const source: InterestSource | undefined = view.sources.find((s) => s.accountId === accountId);
  const choices: Choice[] = [
    ...view.sources.map((s) => ({ id: s.accountId, label: label(s), type: s.subtypeCode })),
    ...view.unlinked.map((u) => ({ id: u.accountId, label: label(u), type: u.subtypeCode })),
  ];
  const editing = source !== undefined;
  const own = source ? source.own : true;
  const today = view.today;
  const [id, setId] = useState(accountId);
  const [rate, setRate] = useState(source?.ratePercent != null ? String(source.ratePercent) : "");
  const [frequency, setFrequency] = useState(source?.creditFrequency && source.creditFrequency !== "on_maturity" && FREQUENCY_WORD[source.creditFrequency] ? source.creditFrequency : "monthly");
  const [recordMode, setRecordMode] = useState(source?.recordMode === "month" ? "month" : "day");
  const [anchor, setAnchor] = useState(source?.creditAnchor ?? `${today.slice(0, 8)}01`);
  const [from, setFrom] = useState(today);
  const [maxAge, setMaxAge] = useState(source ? String(source.maxAgeDays ?? "") : String(view.ownMaxAgeDays));
  const [paused, setPaused] = useState(source?.paused ?? false);
  const [principal, setPrincipal] = useState(source?.fdPrincipal != null ? String(source.fdPrincipal) : "");
  const [booked, setBooked] = useState(source?.fdBookedOn ?? "");
  const [maturity, setMaturity] = useState(source?.fdMaturityOn ?? "");
  const [payout, setPayout] = useState(source?.fdPayout && FD_PAYOUT_WORD[source.fdPayout] ? source.fdPayout : "cumulative");
  const [simple, setSimple] = useState(source?.fdCompounding === "simple");
  const [payTo, setPayTo] = useState(source?.payoutAccountId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  const original = source?.ratePercent ?? null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    dialog.current?.querySelector<HTMLElement>("select:not([disabled]), input:not([disabled])")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const picked = choices.find((c) => c.id === id);
  const fd = picked?.type === "fixed_deposit";
  const rateChanged = editing && own && original != null && Number(rate) !== original;
  const cash = choices.filter((c) => CASH.has(c.type));
  const deposits = choices.filter((c) => c.type === "fixed_deposit");
  const pct = Number(rate) > 0 ? Number(rate) : 5.5;
  const perDay = formatMoney((100000 * pct) / 100 / 365);
  const day = (n: number) => SHORT_DAY.format(new Date(Date.parse(`${today}T00:00:00Z`) - n * DAY_MS));
  const fdForm = { principal, booked, maturity, payout, simple };
  const figures = fdFigures(rate, fdForm) ?? { perPay: 0, maturity: null, interest: null };
  const perPayout = (value: string) => ((Number(principal) || 0) * (Number(rate) || 0)) / 100 / ({ monthly: 12, quarterly: 4, yearly: 1 } as Record<string, number>)[value];
  const payoutLabel = cash.find((c) => c.id === payTo)?.label ?? "";
  const nextPeriod = nextPay(anchor, MONTHS[frequency], today);
  const nextFdPay = booked && MONTHS[payout] ? nextPay(booked, MONTHS[payout], today) : null;

  async function save() {
    if (busy) return;
    if (!id) return setError("Choose the account.");
    if (own && !(Number(rate) > 0 && Number(rate) <= 100)) return setError("Enter the interest rate per year.");
    if (fd) {
      if (!(Number(principal) > 0)) return setError("Enter the amount deposited.");
      if (!booked || !maturity) return setError("Enter the start and maturity dates.");
      if (maturity <= booked) return setError("The maturity date must be after the start date.");
      if (payout !== "cumulative" && !payTo) return setError("Choose the savings account the interest is paid into.");
    }
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = { accountId: id, paused };
    if (own) {
      body.annualRatePercent = Number(rate);
      if (rateChanged) body.effectiveFrom = from;
    }
    if (fd) {
      body.fdTerms = { principal: Number(principal), bookedOn: booked, maturityOn: maturity, payout, ...(payout === "cumulative" ? { compounding: simple ? "simple" : "quarterly" } : {}) };
      if (payout !== "cumulative") body.payoutAccountId = payTo;
    } else {
      body.creditFrequency = frequency;
      if (frequency === "daily") body.recordMode = recordMode;
      else body.creditAnchor = anchor;
      if (maxAge) body.balanceMaxAgeDays = Number(maxAge);
    }
    const result = await apiPost<InterestAccountResult>(ENDPOINTS.interest.accountUpdate, body);
    setBusy(false);
    if (!result.ok || !result.data) return setError(result.error);
    onSaved(result.data);
  }

  const account = (
    <>
      <div className={styles.pair}>
        <label className={styles.field}>
          <span>Account</span>
          <select value={id} disabled={editing} onChange={(event) => setId(event.target.value)}>
            <option value="">Choose…</option>
            {cash.length ? <optgroup label="Savings and current">{cash.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</optgroup> : null}
            {deposits.length ? <optgroup label="Fixed deposits">{deposits.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</optgroup> : null}
          </select>
        </label>
        <label className={styles.field}>
          <span>Interest rate per year</span>
          <span className={styles.addon}>
            <input type="number" min={0} max={100} step={0.01} inputMode="decimal" disabled={!own} value={rate} placeholder={fd ? "e.g. 7.1" : "e.g. 6.5"} onChange={(event) => setRate(event.target.value)} />
            <em>% a year</em>
          </span>
        </label>
      </div>
      {own ? null : <p className={styles.hint}>This account follows the bank&apos;s published rate, kept up to date for you. You can still choose how the interest is paid and shown.</p>}
      {rateChanged ? (
        <label className={styles.field}>
          <span>The new rate starts on</span>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <small className={styles.hint}>Days before this keep the old rate.</small>
        </label>
      ) : null}
    </>
  );

  const savingsSteps = (
    <>
      <Step n={2} title="When does the bank pay it?">
        <div className={styles.opts} role="radiogroup" aria-label="When the bank pays the interest">
          {FREQUENCIES.map((f) => (
            <button key={f.value} type="button" role="radio" aria-checked={frequency === f.value} className={frequency === f.value ? `${styles.opt} ${styles.on}` : styles.opt} onClick={() => setFrequency(f.value)}>
              <b>{f.label}</b>
              <small>{f.hint}</small>
            </button>
          ))}
        </div>
      </Step>
      <Step n={3} title={frequency === "daily" ? "How should it show in Transactions?" : "When does a period start?"}>
        {frequency === "daily" ? (
          <div className={`${styles.opts} ${styles.two}`} role="radiogroup" aria-label="How the daily interest shows in Transactions">
            <button type="button" role="radio" aria-checked={recordMode === "day"} className={recordMode === "day" ? `${styles.opt} ${styles.on}` : styles.opt} onClick={() => setRecordMode("day")}>
              <b>A new entry every day</b>
              <small>One small entry for each day</small>
              <span className={styles.mock}>
                {[1, 2, 3].map((n) => <span key={n}><i>Interest · {day(n)}</i><em>{perDay}</em></span>)}
              </span>
            </button>
            <button type="button" role="radio" aria-checked={recordMode === "month"} className={recordMode === "month" ? `${styles.opt} ${styles.on}` : styles.opt} onClick={() => setRecordMode("month")}>
              <b>One entry for the month</b>
              <small>Grows every night</small>
              <span className={styles.mock}>
                <span><i>{MONTH_NAME.format(new Date(`${today}T00:00:00Z`))} interest · to date</i><em>{formatMoney((100000 * pct) / 100 / 365 * 13)}</em></span>
                <span className={styles.note}>↻ updated each night</span>
              </span>
            </button>
          </div>
        ) : (
          <>
            <label className={styles.field}>
              <span>A period starts on</span>
              <input type="date" value={anchor} onChange={(event) => setAnchor(event.target.value)} />
              <small className={styles.hint}>
                The interest is paid at the end of each period{nextPeriod ? ` — next on ${formatDay(nextPeriod)}` : ""}. Quarters ending March, June, September and December start on 1 January.
              </small>
            </label>
            <div className={styles.mock}><span><i>Interest paid · end of period</i><em>one entry each time</em></span></div>
          </>
        )}
      </Step>
    </>
  );

  const fdSteps = (
    <>
      <Step n={2} title="The deposit">
        <div className={styles.trio}>
          <label className={styles.field}>
            <span>Amount deposited</span>
            <span className={styles.addon}><em>₹</em><input type="number" min={1} step={1} inputMode="decimal" value={principal} placeholder="e.g. 100000" onChange={(event) => setPrincipal(event.target.value)} /></span>
          </label>
          <label className={styles.field}><span>Started on</span><input type="date" value={booked} onChange={(event) => setBooked(event.target.value)} /></label>
          <label className={styles.field}><span>Matures on</span><input type="date" value={maturity} onChange={(event) => setMaturity(event.target.value)} /></label>
        </div>
      </Step>
      <Step n={3} title="How is the interest paid?">
        <div className={`${styles.opts} ${styles.two}`} role="radiogroup" aria-label="How the FD interest is paid">
          {FD_PAYOUTS.map((p) => (
            <button key={p.value} type="button" role="radio" aria-checked={payout === p.value} className={payout === p.value ? `${styles.opt} ${styles.on}` : styles.opt} onClick={() => setPayout(p.value)}>
              <b>{p.label}</b>
              <small>{p.hint}</small>
              <span className={styles.mock}>
                {p.value === "cumulative" ? (
                  <>
                    <span><i>At maturity{maturity ? ` · ${formatDay(maturity)}` : ""}</i><em>{figures.maturity != null ? formatMoney(figures.maturity) : "—"}</em></span>
                    <span className={styles.note}>{simple ? "simple interest" : "↻ grows every 3 months"}</span>
                  </>
                ) : (
                  <span><i>Interest · {({ monthly: "each month", quarterly: "every 3 months", yearly: "each year" } as Record<string, string>)[p.value]}</i><em>{perPayout(p.value) > 0 ? formatMoney(perPayout(p.value)) : "—"}</em></span>
                )}
              </span>
            </button>
          ))}
        </div>
      </Step>
      <Step n={4} title={payout === "cumulative" ? "Compounding" : "Where does it go?"}>
        {payout === "cumulative" ? (
          <>
            <label className={styles.check}>
              <input type="checkbox" checked={simple} onChange={(event) => setSimple(event.target.checked)} />
              <span>Simple interest, no compounding (usual for deposits under 6 months)</span>
            </label>
            <p className={styles.hint}>The interest stays in the deposit. On the maturity date one entry for all of it is added to this FD.</p>
          </>
        ) : (
          <label className={styles.field}>
            <span>Paid into</span>
            <select value={payTo} onChange={(event) => setPayTo(event.target.value)}>
              <option value="">Choose the savings account…</option>
              {cash.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <small className={styles.hint}>
              Each payment becomes an Interest entry on that account, and its balance shown goes up by it. Payments are counted from the start date{nextFdPay ? ` — next on ${formatDay(nextFdPay)}` : ""}.
            </small>
          </label>
        )}
      </Step>
    </>
  );

  return (
    <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialog} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="interest-sheet-title">
        <div className={styles.head}>
          <div>
            <span className={styles.kicker}>INTEREST{fd ? " · FIXED DEPOSIT" : ""}</span>
            <h3 id="interest-sheet-title">{editing ? (fd ? "Interest on this deposit" : "Interest on this account") : "Add an account that earns interest"}</h3>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className={styles.body}>
          <Step n={1} title="Account and rate">{account}</Step>
          {picked ? (fd ? fdSteps : savingsSteps) : null}
          {picked ? (
            <details className={styles.more}>
              <summary>More settings</summary>
              {fd ? null : (
                <label className={styles.field}>
                  <span>Use a balance up to … days old</span>
                  <span className={styles.addon}>
                    <input type="number" min={1} max={120} step={1} inputMode="numeric" value={maxAge} onChange={(event) => setMaxAge(event.target.value)} />
                    <em>days</em>
                  </span>
                  <small className={styles.hint}>Interest is worked out from the latest balance you recorded or that an accepted payment left. An older balance is not used.</small>
                </label>
              )}
              <label className={styles.check}>
                <input type="checkbox" checked={paused} onChange={(event) => setPaused(event.target.checked)} />
                <span>Paused — nothing is worked out until turned back on</span>
              </label>
            </details>
          ) : null}
        </div>
        <div className={styles.foot}>
          <p className={styles.sentence}>
            {picked ? exampleSentence({ ratePercent: rate, frequency, recordMode, anchor, fd, fdForm, payoutLabel }, today) : "Choose an account to begin."}
          </p>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className={styles.primary} onClick={save} disabled={busy || !picked}>{busy ? "Saving…" : editing ? "Save" : "Add and work it out"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
