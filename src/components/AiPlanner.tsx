"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { LifePlannerAnswers, LifePlannerResult, LifePlannerView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./AiPlanner.module.css";
import cardStyles from "./ConnectionCard.module.css";
import Panel from "./Panel";
import StateMessage from "./StateMessage";

const GOALS: [string, string][] = [
  ["safety", "Emergency money (a safety net)"],
  ["buy", "Something to buy (bike, phone, trip)"],
  ["home", "A home"],
  ["edu", "My child's studies"],
  ["retire", "Life after work (retirement)"],
  ["debt", "Clear my debt"],
  ["custom", "Something else"],
];
const STEPS = ["About you", "Your goal", "Your guesses", "Your plan"];
const CALC_DELAY_MS = 350;
const SLIDER_MAX_MIN = 100000;

const digits = (value: string) => Number(value.replace(/[^0-9.]/g, "")) || 0;
const lakh = (n: number) => (n >= 1e7 ? `(${+(n / 1e7).toFixed(2)} crore)` : n >= 1e5 ? `(${+(n / 1e5).toFixed(2)} lakh)` : "");
const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

function span(total: number) {
  const y = Math.floor(total / 12);
  const m = total % 12;
  return [y ? `${y} ${y === 1 ? "year" : "years"}` : "", m ? months(m) : ""].filter(Boolean).join(" ") || "0 months";
}

function when(on: string | null) {
  if (!on) return "";
  const [year, month] = on.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-GB", { month: "short", year: "numeric" });
}

// The defaults of a goal, from the user's own figures; the time and amount stay theirs to change.
function preset(a: LifePlannerAnswers, goal: string): LifePlannerAnswers {
  const cushion = Math.min(12, (a.dependants >= 1 ? 9 : 6) + (a.varies ? 3 : 0));
  const next = { ...a, goal, monthly: null, bankFirst: goal !== "buy" };
  if (goal === "safety") return { ...next, target: Math.round(cushion * a.spend), months: 36, have: a.bank };
  if (goal === "buy") return { ...next, target: 120000, months: 12, have: 0 };
  if (goal === "home") return { ...next, target: 2500000, months: 96, have: 0 };
  if (goal === "edu") return { ...next, target: 1500000, months: 144, have: 0 };
  if (goal === "retire") return { ...next, target: Math.round(a.multiple * Math.max(0, a.spend - a.pension) * 12), have: a.invest };
  if (goal === "debt") return { ...next, target: a.debts, months: 12, have: 0 };
  return { ...next, target: 1000000, months: 60, have: 0 };
}

function stepError(a: LifePlannerAnswers, step: number) {
  if (step === 1) {
    if (!(a.age >= 18 && a.age <= 80)) return "Enter an age from 18 to 80.";
    if (!(a.income > 0)) return "Add what comes in each month to continue.";
  }
  if (step === 2) {
    if (!(a.target > 0)) return "Enter an amount above zero.";
    if (a.goal === "retire" && !(a.retireAge > a.age && a.retireAge <= 80)) return "Stop-working age must be above your age and up to 80.";
    if (a.goal !== "retire" && !(a.months >= 1 && a.months <= 600)) return "Choose a time from 1 month to 50 years.";
  }
  return "";
}

function Money({ id, label, value, onChange, note }: { id: string; label: string; value: number; onChange: (n: number) => void; note?: string }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.input}>
        <span aria-hidden="true">₹</span>
        <input id={id} inputMode="numeric" autoComplete="off" value={value ? String(Math.round(value)) : ""} onChange={(e) => onChange(digits(e.target.value))} aria-describedby={`${id}-w`} />
      </div>
      <small id={`${id}-w`} className={styles.sub}>{lakh(value)}{note ? ` ${note}` : ""}</small>
    </div>
  );
}

function Plain({ id, label, value, suffix, max, onChange }: { id: string; label: string; value: number; suffix?: string; max: number; onChange: (n: number) => void }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.input}>
        <input id={id} inputMode="decimal" autoComplete="off" value={value ? String(value) : ""} onChange={(e) => onChange(Math.min(max, digits(e.target.value)))} />
        {suffix ? <span aria-hidden="true">{suffix}</span> : null}
      </div>
    </div>
  );
}

function Choice({ label, options, value, onPick }: { label: string; options: [string, string][]; value: string; onPick: (v: string) => void }) {
  const id = `lg-${label.replace(/\W+/g, "")}`;
  return (
    <fieldset className={styles.group}>
      <legend id={id}>{label}</legend>
      <div className={styles.row} role="radiogroup" aria-labelledby={id}>
        {options.map(([key, text]) => (
          <button key={key} type="button" role="radio" aria-checked={value === key} className={styles.chip} onClick={() => onPick(key)}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}

const VERDICT: Record<string, (r: LifePlannerResult) => string> = {
  nospare: () => "Spending is as high as income right now, so nothing is left over to save. A first step is to look at where spending can come down.",
  unreachable: () => "This cannot be reached in this time at any amount we can work out. A longer time or a smaller goal would help.",
  within_left: (r) => `You can reach this with what is left over each month (${formatMoney(r.left)}).`,
  within_guide: (r) => `This is inside the usual 20% target, but ${formatMoney(Math.max(0, (r.need ?? 0) - r.left))} more than you have left over now.`,
  above_guide: () => "This is above the usual 20% target of your income. A longer time or a smaller goal would make it easier.",
  over_half: () => "This is more than half of what comes in each month. A longer time or a smaller goal would make it easier.",
  soon_ok: () => "Your investments may cover your spending past age 85, on your own growth guess.",
  soon_short: (r) => `Your investments may cover your spending until about age ${r.lastsToAge}. A later stop-working age, lower spending or more income after you stop would make the money last longer.`,
};

function Result({ a, r, saved, busy, onMonthly, onBankFirst, onSave, onEdit, onDelete }: {
  a: LifePlannerAnswers;
  r: LifePlannerResult;
  saved: boolean;
  busy: boolean;
  onMonthly: (n: number) => void;
  onBankFirst: () => void;
  onSave: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const goalName = GOALS.find(([key]) => key === a.goal)?.[1] ?? "Goal";
  const debt = a.goal === "debt";
  const text = (VERDICT[r.verdict] ?? (() => ""))(r);
  const bad = r.verdict !== "within_left" && r.verdict !== "soon_ok" && r.verdict !== "within_guide";
  const checks = [
    { key: "Share of income saved", value: `${r.shareSaved.toFixed(1)}%`, guide: "Usual target: at least 20%", met: r.metShare },
    { key: "Emergency money", value: r.bankMonths === null ? "not set" : `${r.bankMonths.toFixed(1)} months`, guide: `Usual target: ${months(r.cushionMonths)} of spending`, met: r.metBank },
    { key: "Card use", value: r.cardUse === null ? "no card" : `${r.cardUse.toFixed(0)}% of limit`, guide: "Usual target: under 30% of the limit", met: r.metCard },
    { key: "Loan payments", value: `${r.emiShare.toFixed(0)}% of income`, guide: "Usual target: under 40% of income", met: r.metEmi },
  ];
  const metCount = checks.filter((c) => c.met).length;
  const smax = Math.max(SLIDER_MAX_MIN, Math.ceil(((r.need ?? 0) * 1.5) / 5000) * 5000, Math.ceil(a.income / 5000) * 5000);
  return (
    <div className={styles.result}>
      <div className={styles.hero}>
        <h3>{goalName}</h3>
        {r.retiringSoon ? (
          <p className={styles.big}>About {r.lastsMonths !== null && r.lastsMonths >= 600 ? "50+ years" : span(r.lastsMonths ?? 0)}<small> your investments may last</small></p>
        ) : r.need === null ? (
          <p className={styles.big}>Not reachable<small> in this time</small></p>
        ) : (
          <p className={styles.big}>{formatMoney(r.need)}<small>{debt ? ` a month to clear it in ${span(r.months)}` : " a month, in today's money"}</small></p>
        )}
        {!r.retiringSoon && r.need !== null && !debt ? <p className={styles.sub}>Reaches {formatMoney(r.target)} (today&apos;s money) in {span(r.months)}. In future prices that is about {formatMoney(r.targetFuture)}.</p> : null}
        {debt && r.debtInterest !== null ? <p className={styles.sub}>Interest on the way: about {formatMoney(r.debtInterest)}. Many people carry debt, and a clear order helps.</p> : null}
        {r.retiringSoon ? <p className={styles.sub}>Spending {formatMoney(r.spendAfterPension)} a month in today&apos;s money after your pension, with {a.growth}% growth and {a.inflation}% rising prices. Your own guess, not a promise.</p> : null}
        <div className={styles.kv}>
          <div><small>Left over each month</small><b>{formatMoney(r.left)}</b></div>
          <div><small>Usual target (20% of income)</small><b>{formatMoney(r.guide)}</b></div>
        </div>
        <p className={`${styles.verdict} ${bad ? styles.act : ""}`}>{bad ? <b className={styles.lab}>▲ Check this </b> : null}{text}</p>
        {r.lowMonthShare !== null ? <p className={styles.sub}>In a low month ({formatMoney(a.lowIncome)}) this is {r.lowMonthShare.toFixed(0)}% of income.</p> : null}
        {a.goal === "retire" && !r.retiringSoon && r.alternatives.length ? (
          <ul className={styles.alt} aria-label="Other stop-working ages">
            {r.alternatives.map((x) => <li key={x.age}><span>Stop working at {x.age}</span><b>{x.need === null ? "cannot be reached" : `${formatMoney(x.need)} a month`}</b></li>)}
          </ul>
        ) : null}
        {r.retiringSoon ? null : (
          <div className={styles.actions}>
            <button type="button" className={cardStyles.primary} onClick={onSave} disabled={busy || r.need === null}>{saved ? "Saved as my monthly target" : "Save as my monthly target"}</button>
          </div>
        )}
        {saved ? <p className={styles.sub} role="status">Saved. Your health checks and monthly target now show on your Overview dashboard.</p> : null}
      </div>

      {r.retiringSoon ? null : (
        <div className={styles.block}>
          <h3>Steps to take, in order</h3>
          <p className={styles.sub}>One way to order it. Move the amount to see how the time changes.</p>
          <label htmlFor="planner-monthly" className={styles.mlabel}>Save each month: <b>{formatMoney(r.monthly)}</b> ({((r.monthly / a.income) * 100).toFixed(0)}% of income)</label>
          <input id="planner-monthly" type="range" min={500} max={smax} step={500} value={Math.min(smax, Math.max(500, r.monthly))} onChange={(e) => onMonthly(Number(e.target.value))} aria-valuetext={`${formatMoney(r.monthly)} a month`} />
          <div className={styles.row}>
            <button type="button" className={cardStyles.secondary} onClick={() => onMonthly(r.guide)}>Use the usual target ({formatMoney(r.guide)})</button>
            {r.need !== null ? <button type="button" className={cardStyles.secondary} onClick={() => onMonthly(r.need ?? 0)}>Use what I need ({formatMoney(r.need)})</button> : null}
            {a.goal !== "safety" && !debt ? <button type="button" role="switch" aria-checked={a.bankFirst} className={styles.chip} onClick={onBankFirst}>Emergency money first</button> : null}
          </div>
          <ol className={styles.ladder}>
            {a.bill > 0 ? <li><b>Card bill: {formatMoney(a.bill)}{a.billDue ? ` due ${a.billDue}` : ""}</b><span className={styles.sub}>Many people clear the card bill first, as it avoids interest.</span></li> : null}
            {a.goal !== "safety" ? (
              <li>
                <b>{r.bankGap > 0 ? `Emergency money: ${formatMoney(r.bankGap)} short of ${months(r.cushionMonths)}` : `Emergency money covers ${months(r.cushionMonths)}`}</b>
                <span className={styles.sub}>{r.bankGap > 0 ? `About ${span(r.bankGapMonths)} at ${formatMoney(r.monthly)} a month.` : "Nothing to fill."}</span>
              </li>
            ) : null}
            <li>
              <b>{goalName}: {formatMoney(r.target)}</b>
              <span className={styles.sub}>
                {debt
                  ? r.reachMonths !== null ? `Clear in about ${span(r.reachMonths)} (${when(r.reachOn)}) at ${formatMoney(r.monthly)} a month${r.debtInterest !== null ? `, with about ${formatMoney(r.debtInterest)} of interest` : ""}.` : "This amount does not cover the interest. Raise it."
                  : r.reachMonths !== null ? `Reached in about ${span(r.reachMonths)} (${when(r.reachOn)}) at ${formatMoney(r.monthly)} a month${r.reachMonths > r.months ? ", later than your time." : ", inside your time."}` : "Not within 60 years at this amount. Raise the amount or lower the goal."}
              </span>
            </li>
          </ol>
        </div>
      )}

      <details className={styles.more}>
        <summary>Health check <span className={styles.sub}>{metCount} of 4 checks met</span></summary>
        {checks.map((c) => (
          <div key={c.key} className={styles.check}>
            <b>{c.key}: {c.value}</b> <span className={c.met ? styles.met : styles.watch}>{c.met ? "✓ Met" : "◆ Room to improve"}</span>
            <div className={styles.sub}>{c.guide}.</div>
          </div>
        ))}
        <p className={styles.sub}>Four rule checks on your own figures. Not a credit score.</p>
      </details>

      <details className={styles.more}>
        <summary>How was this worked out?</summary>
        <dl className={styles.how}>
          <dt>Goal in today&apos;s money</dt><dd>{formatMoney(r.target)}</dd>
          <dt>Time</dt><dd>{span(r.months)}</dd>
          <dt>Already set aside</dt><dd>{formatMoney(r.have)}</dd>
          <dt>Growth you chose</dt><dd>{r.growthUsed}%</dd>
          <dt>Prices rise</dt><dd>{a.inflation}%</dd>
          <dt>Growth after prices</dt><dd>{r.realGrowth.toFixed(2)}%</dd>
          <dt>Emergency money target</dt><dd>{months(r.cushionMonths)} = {formatMoney(r.cushionAmount)}</dd>
          <dt>Left over each month</dt><dd>{formatMoney(a.income)} − {formatMoney(a.spend)}</dd>
        </dl>
        <p className={styles.sub}>We save at the end of each month, add growth after prices, and fill emergency money first when that switch is on. Tax is not counted. The usual targets (20% saved, {months(r.cushionMonths)}, 30% card use, 40% loan payments) are common guides, not rules for you.</p>
      </details>

      <p className={styles.disc}>These are guides from figures you entered and a growth rate you chose. They are not a forecast or financial advice, and not SEBI-registered investment advice. No AI is used here: every number comes from fixed rules. For big decisions talk to a qualified adviser.</p>
      <div className={styles.row}>
        <button type="button" className={cardStyles.secondary} onClick={onEdit}>Change my answers</button>
        <button type="button" className={cardStyles.secondary} onClick={onDelete} disabled={busy}>Delete my answers</button>
      </div>
    </div>
  );
}

// The AI Life planner: asks your age, goal, time and growth, then works out by rule what to save a month. Answers are kept until you delete them.
export default function AiPlanner() {
  const { data, loading, error, reload } = useApi<LifePlannerView>(ENDPOINTS.life.plannerView);
  const [a, setA] = useState<LifePlannerAnswers | null>(null);
  const [step, setStep] = useState(1);
  const [result, setResult] = useState<LifePlannerResult | null>(null);
  const [unit, setUnit] = useState<"months" | "years">("years");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!data || a) return;
    if (data.saved) {
      setA(data.saved);
      setResult(data.result);
      setStep(4);
      setSaved(true);
    } else {
      setA(data.prefill);
    }
  }, [data, a]);

  useEffect(() => {
    // Answers that are still the saved ones already came with their result in the planner view.
    if (step !== 4 || !a || a === data?.saved) return undefined;
    let live = true;
    const timer = setTimeout(async () => {
      const got = await apiPost<LifePlannerResult>(ENDPOINTS.life.plannerCalc, a);
      if (live && got.ok) setResult(got.data);
      if (live && !got.ok) setNote(got.error);
    }, CALC_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, a]);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  if (loading && !data) return <StateMessage kind="loading" text="Reading your figures…" />;
  if (error || !data || !a) return <StateMessage kind="error" text={error || "The planner could not be loaded."} onRetry={reload} />;

  const set = (patch: Partial<LifePlannerAnswers>) => {
    setSaved(false);
    setA((old) => {
      if (!old) return old;
      const next = { ...old, ...patch, monthly: "monthly" in patch ? (patch.monthly ?? null) : null };
      if (next.goal === "retire" && ("multiple" in patch || "pension" in patch || "spend" in patch)) next.target = Math.round(next.multiple * Math.max(0, next.spend - next.pension) * 12);
      if (next.goal === "safety" && ("spend" in patch || "dependants" in patch || "varies" in patch)) next.target = Math.round(Math.min(12, (next.dependants >= 1 ? 9 : 6) + (next.varies ? 3 : 0)) * next.spend);
      return next;
    });
  };
  const err = stepError(a, step);
  const go = (to: number) => {
    setStep(to);
    setNote("");
  };
  // Moving on also saves the answers to the user's account, so nothing is lost if they leave.
  async function keep(to: number) {
    go(to);
    if (!a) return;
    const got = await apiPost<LifePlannerResult>(ENDPOINTS.life.plannerSave, a);
    if (got.ok && got.data && !got.data.error) setNote("Saved to your account.");
    else if (!got.ok) setNote("Could not save just now. Your answers are still on this screen.");
  }
  const time = unit === "years" ? Math.round((a.months / 12) * 10) / 10 : a.months;

  async function save() {
    if (!a) return;
    setBusy(true);
    const got = await apiPost<LifePlannerResult>(ENDPOINTS.life.plannerSave, { ...a, monthly: result?.monthly ?? a.monthly });
    setBusy(false);
    if (got.ok && got.data && !got.data.error) {
      setSaved(true);
      setNote("");
    } else setNote(got.ok ? (got.data?.error ?? "") : got.error);
  }

  async function remove() {
    setBusy(true);
    const got = await apiPost<LifePlannerView>(ENDPOINTS.life.plannerDelete);
    setBusy(false);
    if (!got.ok || !got.data) {
      setNote(got.ok ? "Could not delete. Try again." : got.error);
      return;
    }
    setA(got.data.prefill);
    setResult(null);
    setSaved(false);
    setStep(1);
    setNote("Your answers are deleted.");
  }

  return (
    <Panel title="Plan a goal" hint="Answer a few simple questions and we work out how much to put away each month. Your answers are saved to your account, so you can come back to them. Every number comes from fixed rules, not from AI.">
      <ol className={styles.dots} aria-label={`Step ${step} of 4: ${STEPS[step - 1]}`}>
        {STEPS.map((name, k) => <li key={name} className={k < step ? styles.on : ""} aria-current={k + 1 === step ? "step" : undefined}><span className={styles.sr}>{name}</span></li>)}
        <li className={styles.sub}>{step}/4</li>
      </ol>
      <div role="status" aria-live="polite" className={styles.sub}>{note}</div>

      {step === 1 ? (
        <div className={styles.step}>
          <h3 ref={heading} tabIndex={-1}>First, tell us about you</h3>
          <p className={styles.notice}>We ask only what we need to work out your plan. Your answers are saved to your account and kept until you delete them. You can delete them at the bottom of your plan.</p>
          <div className={styles.grid}>
            <Plain id="planner-age" label="How old are you?" value={a.age} suffix="years" max={120} onChange={(n) => set({ age: n })} />
            <Choice label="Does anyone depend on you for money? (children, parents or a partner)" options={[["0", "No one"], ["1", "1 person"], ["2", "2 or more"]]} value={String(Math.min(2, a.dependants))} onPick={(v) => set({ dependants: Number(v) })} />
            <Choice label="Is your income the same every month?" options={[["no", "Yes, about the same"], ["yes", "No, it changes"]]} value={a.varies ? "yes" : "no"} onPick={(v) => set({ varies: v === "yes" })} />
          </div>
          <details className={styles.more}>
            <summary>Check your numbers <span className={styles.sub}>{formatMoney(a.income)} in, {formatMoney(a.spend)} out each month</span></summary>
            <p className={styles.sub}>We read these from your own accounts. If one looks wrong, type the right amount.</p>
            <div className={styles.grid}>
              <Money id="planner-income" label="Money coming in each month" value={a.income} onChange={(n) => set({ income: n })} />
              {a.varies ? <Money id="planner-low" label="Money coming in a low month" value={a.lowIncome} onChange={(n) => set({ lowIncome: n })} /> : null}
              <Money id="planner-spend" label="Money going out each month" value={a.spend} onChange={(n) => set({ spend: n })} />
              <Money id="planner-emi" label="Loan EMIs you pay each month" value={a.emi} onChange={(n) => set({ emi: n })} />
              <Money id="planner-bank" label="Money in your bank" value={a.bank} onChange={(n) => set({ bank: n })} />
              <Money id="planner-invest" label="Your investments (total)" value={a.invest} onChange={(n) => set({ invest: n })} />
              <Money id="planner-debts" label="Money you owe (loans and cards)" value={a.debts} onChange={(n) => set({ debts: n })} />
              <Money id="planner-limit" label="Credit card limit" value={a.cardLimit} onChange={(n) => set({ cardLimit: n })} />
              <Money id="planner-used" label="Credit card used so far" value={a.cardUsed} onChange={(n) => set({ cardUsed: n })} />
              <Money id="planner-bill" label="Credit card bill to pay" value={a.bill} onChange={(n) => set({ bill: n })} />
            </div>
          </details>
          <p className={styles.err} role="alert">{err}</p>
          <div className={styles.actions}><button type="button" className={cardStyles.primary} onClick={() => keep(2)} disabled={!!err}>Next</button></div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className={styles.step}>
          <h3 ref={heading} tabIndex={-1}>What are you saving for?</h3>
          <Choice label="Goal" options={GOALS} value={a.goal} onPick={(v) => { setSaved(false); setA(preset(a, v)); }} />
          <div className={styles.grid}>
            <Money id="planner-target" label={a.goal === "debt" ? "How much do you owe in total?" : "How much will it cost, at today's prices?"} value={a.target} onChange={(n) => set({ target: n })} />
            {a.goal === "debt" ? <Plain id="planner-rate" label="Interest you pay each year" value={a.rate} suffix="%" max={60} onChange={(n) => set({ rate: n })} /> : null}
            {a.goal === "retire" ? (
              <>
                <Plain id="planner-retire" label="At what age do you want to stop working?" value={a.retireAge} max={80} onChange={(n) => set({ retireAge: n })} />
                <Money id="planner-pension" label="Pension or other money you will get each month after you stop" value={a.pension} onChange={(n) => set({ pension: n })} />
                <Plain id="planner-mult" label="How many years of spending to keep aside? (30 is a common guide)" value={a.multiple} suffix="times" max={40} onChange={(n) => set({ multiple: Math.max(20, n) })} />
              </>
            ) : (
              <div className={styles.field}>
                <label htmlFor="planner-time">In how long do you want it?</label>
                <div className={styles.row}>
                  <div className={styles.input} style={{ maxWidth: 120 }}>
                    <input id="planner-time" inputMode="decimal" autoComplete="off" value={time || ""} onChange={(e) => set({ months: Math.round(digits(e.target.value) * (unit === "years" ? 12 : 1)) })} />
                  </div>
                  <Choice label="Unit" options={[["months", "Months"], ["years", "Years"]]} value={unit} onPick={(v) => setUnit(v as "months" | "years")} />
                </div>
              </div>
            )}
            {a.goal === "debt" ? null : <Money id="planner-have" label="How much have you already kept aside for it?" value={a.have} onChange={(n) => set({ have: n })} />}
          </div>
          {a.goal === "retire" ? <p className={styles.sub}>We start from {a.multiple} times a year of your spending (after any pension). It is a common guide and you can change it.</p> : null}
          {a.goal === "edu" ? <p className={styles.sub}>College costs often rise faster than prices. Raise the amount if you are unsure.</p> : null}
          <p className={styles.err} role="alert">{err}</p>
          <div className={styles.actions}>
            <button type="button" className={cardStyles.secondary} onClick={() => go(1)}>Back</button>
            <button type="button" className={cardStyles.primary} onClick={() => keep(3)} disabled={!!err}>Next</button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className={styles.step}>
          <h3 ref={heading} tabIndex={-1}>Two guesses about the future</h3>
          <p className={styles.sub}>Nobody can know these, so they are your own guesses and not promises. Not sure? Keep the numbers we picked.</p>
          <Choice label="How much do you think your savings grow in a year?" options={[["4", "Slow (4%)"], ["6", "Medium (6%)"], ["8", "Fast (8%)"]]} value={String(a.growth)} onPick={(v) => set({ growth: Number(v) })} />
          <div className={styles.grid}>
            <Plain id="planner-growth" label="Or type your own number" value={a.growth} suffix="%" max={12} onChange={(n) => set({ growth: n })} />
            <Plain id="planner-inflation" label="How much do you think prices go up in a year? (5% is common)" value={a.inflation} suffix="%" max={12} onChange={(n) => set({ inflation: n })} />
          </div>
          <div className={styles.actions}>
            <button type="button" className={cardStyles.secondary} onClick={() => go(2)}>Back</button>
            <button type="button" className={cardStyles.primary} onClick={() => keep(4)}>See my plan</button>
          </div>
        </div>
      ) : null}

      {step === 4 ? (
        result && result.error ? (
          <div className={styles.step}>
            <h3 ref={heading} tabIndex={-1}>Your plan</h3>
            <StateMessage kind="error" text={result.error} />
            <div className={styles.actions}><button type="button" className={cardStyles.secondary} onClick={() => go(1)}>Change my answers</button></div>
          </div>
        ) : result ? (
          <div>
            <h3 ref={heading} tabIndex={-1} className={styles.sr}>Your plan</h3>
            <Result a={a} r={result} saved={saved} busy={busy} onMonthly={(n) => set({ monthly: n })} onBankFirst={() => set({ bankFirst: !a.bankFirst })} onSave={save} onEdit={() => go(1)} onDelete={remove} />
          </div>
        ) : (
          <StateMessage kind="loading" text="Working it out…" />
        )
      ) : null}
    </Panel>
  );
}
