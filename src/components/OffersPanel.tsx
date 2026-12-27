"use client";

import { FormEvent, ReactNode, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { AccountsOverview, Offer, OffersData } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import pick from "./AddAccountForm.module.css";
import cardStyles from "./ConnectionCard.module.css";
import styles from "./OffersPanel.module.css";
import Panel from "./Panel";
import subs from "./SubscriptionsPanel.module.css";
import StateMessage from "./StateMessage";

const Svg = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const PencilIcon = () => <Svg><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="M13.5 6.5l4 4" /></Svg>;
const TrashIcon = () => <Svg><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10 11v6M14 11v6" /></Svg>;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const BENEFIT_TYPES: [Offer["benefitType"], string][] = [["percent", "% of the payment"], ["flat", "Fixed ₹ per payment"], ["per_block", "₹ for every block of ₹"]];
const UNITS: [Offer["rewardUnit"], string][] = [["cashback", "Cashback"], ["discount", "Discount"], ["coupon", "Coupon"]];
const MODES: [Offer["paymentMode"], string][] = [["any", "Any way"], ["upi", "UPI only"], ["card", "Card only (not UPI)"]];
const FREQUENCIES: [Offer["frequency"], string][] = [["unlimited", "As often as it applies"], ["one_time", "Once only"], ["limited", "A fixed number of times"]];
const PERIODS: [Offer["period"], string][] = [["none", "No limit per period"], ["day", "Per day"], ["week", "Per week"], ["month", "Per month"], ["cycle", "Per bill cycle"], ["year", "Per year"]];
const PERIOD_WORD: Record<string, string> = { day: "day", week: "week", month: "month", cycle: "bill cycle", year: "year" };

interface Draft {
  id: string;
  accountId: string;
  title: string;
  merchants: string;
  paymentMode: Offer["paymentMode"];
  weekdays: number[];
  benefitType: Offer["benefitType"];
  benefitValue: string;
  blockAmount: string;
  rewardUnit: Offer["rewardUnit"];
  maxBenefit: string;
  minSpend: string;
  maxSpend: string;
  frequency: Offer["frequency"];
  maxUses: string;
  period: Offer["period"];
  cycleDay: string;
  periodMaxUses: string;
  periodMaxBenefit: string;
  validFrom: string;
  validTo: string;
  exclusiveGroup: string;
  notes: string;
  active: boolean;
  verified: boolean;
  applyMode: Offer["applyMode"];
}

const EMPTY: Draft = {
  id: "", accountId: "", title: "", merchants: "", paymentMode: "any", weekdays: [], benefitType: "percent", benefitValue: "", blockAmount: "", rewardUnit: "cashback", maxBenefit: "", minSpend: "", maxSpend: "",
  frequency: "unlimited", maxUses: "", period: "none", cycleDay: "", periodMaxUses: "", periodMaxBenefit: "", validFrom: "", validTo: "", exclusiveGroup: "", notes: "", active: true, verified: false, applyMode: "auto",
};

const text = (value: number | null) => (value === null || value === undefined ? "" : String(value));
const number = (value: string) => (value.trim() === "" ? null : Number(value));

function toDraft(o: Offer): Draft {
  return {
    id: o.id, accountId: o.accountId, title: o.title, merchants: o.merchants ?? "", paymentMode: o.paymentMode, weekdays: (o.weekdays ?? "").split(",").filter((d) => d !== "").map(Number), benefitType: o.benefitType,
    benefitValue: text(o.benefitValue), blockAmount: text(o.blockAmount), rewardUnit: o.rewardUnit, maxBenefit: text(o.maxBenefit), minSpend: text(o.minSpend), maxSpend: text(o.maxSpend), frequency: o.frequency,
    maxUses: text(o.maxUses), period: o.period, cycleDay: text(o.cycleDay), periodMaxUses: text(o.periodMaxUses), periodMaxBenefit: text(o.periodMaxBenefit), validFrom: o.validFrom ?? "", validTo: o.validTo ?? "",
    exclusiveGroup: o.exclusiveGroup ?? "", notes: o.notes ?? "", active: o.active, verified: o.verifyStatus === "verified", applyMode: o.applyMode,
  };
}

function toRequest(d: Draft) {
  return {
    id: d.id || null, accountId: d.accountId, title: d.title.trim(), merchants: d.merchants, paymentMode: d.paymentMode, weekdays: [...d.weekdays].sort().join(","), benefitType: d.benefitType, benefitValue: number(d.benefitValue),
    blockAmount: d.benefitType === "per_block" ? number(d.blockAmount) : null, rewardUnit: d.rewardUnit, maxBenefit: number(d.maxBenefit), minSpend: number(d.minSpend), maxSpend: number(d.maxSpend), frequency: d.frequency,
    maxUses: d.frequency === "limited" ? number(d.maxUses) : null, period: d.period, cycleDay: d.period === "cycle" ? number(d.cycleDay) : null, periodMaxUses: d.period === "none" ? null : number(d.periodMaxUses),
    periodMaxBenefit: d.period === "none" ? null : number(d.periodMaxBenefit), validFrom: d.validFrom || null, validTo: d.validTo || null, active: d.active, verifyStatus: d.verified ? "verified" : "to_verify",
    applyMode: d.applyMode, exclusiveGroup: d.exclusiveGroup.trim() || null, notes: d.notes.trim() || null,
  };
}

// The accounts an offer can belong to: every open account that is not held for its holdings.
function accountChoices(overview: AccountsOverview | null): { id: string; label: string }[] {
  if (!overview) return [];
  return overview.banks.flatMap((bank) => bank.accounts).map((a) => ({ id: a.id, label: `${a.bankName} · ${a.accountName}${a.maskedIdentifier ? ` ${a.maskedIdentifier}` : ""}` }));
}

function valid(d: Draft): boolean {
  const positive = (value: string) => Number(value) > 0;
  const optionalPositive = (value: string) => value.trim() === "" || positive(value);
  return d.accountId !== "" && d.title.trim() !== "" && positive(d.benefitValue) && (d.benefitType !== "percent" || Number(d.benefitValue) <= 100) && (d.benefitType !== "per_block" || positive(d.blockAmount))
    && optionalPositive(d.maxBenefit) && optionalPositive(d.minSpend) && optionalPositive(d.maxSpend) && (d.frequency !== "limited" || positive(d.maxUses))
    && (d.period !== "cycle" || (Number(d.cycleDay) >= 1 && Number(d.cycleDay) <= 28)) && optionalPositive(d.periodMaxUses) && optionalPositive(d.periodMaxBenefit) && (d.validFrom === "" || d.validTo === "" || d.validFrom <= d.validTo);
}

// "5% cashback on swiggy" and the limits, in words.
function summary(o: Offer): { rule: string; limits: string } {
  const unit = o.rewardUnit === "discount" ? "off" : o.rewardUnit === "coupon" ? "coupon" : "cashback";
  const value = o.benefitType === "percent" ? `${o.benefitValue}%` : o.benefitType === "flat" ? formatMoney(o.benefitValue) : `${formatMoney(o.benefitValue)} per ${formatMoney(o.blockAmount ?? 0)}`;
  const where = o.merchants ? o.merchants.split(",").join(", ") : "any payment";
  const parts: string[] = [];
  if (o.maxBenefit !== null) parts.push(`up to ${formatMoney(o.maxBenefit)} a payment`);
  if (o.minSpend !== null) parts.push(`from ${formatMoney(o.minSpend)}`);
  if (o.maxSpend !== null) parts.push(`up to ${formatMoney(o.maxSpend)} spent`);
  if (o.paymentMode === "upi") parts.push("UPI only");
  if (o.paymentMode === "card") parts.push("card only");
  if (o.weekdays) parts.push(o.weekdays.split(",").map((d) => DAYS[Number(d)]).join(" "));
  if (o.frequency === "one_time") parts.push("once");
  if (o.frequency === "limited" && o.maxUses !== null) parts.push(`${o.maxUses} times`);
  if (o.period !== "none") {
    const caps = [o.periodMaxUses !== null ? `${o.periodMaxUses} times` : "", o.periodMaxBenefit !== null ? `${formatMoney(o.periodMaxBenefit)}` : ""].filter(Boolean).join(" or ");
    if (caps) parts.push(`${caps} a ${PERIOD_WORD[o.period]}`);
  }
  if (o.validFrom || o.validTo) parts.push(`${o.validFrom ?? "…"} to ${o.validTo ?? "…"}`);
  return { rule: `${value} ${unit} on ${where}`, limits: parts.join(" · ") };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label>
      <span className={pick.label}>{label}</span>
      {children}
    </label>
  );
}

function OfferForm({ draft, accounts, busy, error, onChange, onSave, onCancel }: { draft: Draft; accounts: { id: string; label: string }[]; busy: boolean; error: string; onChange: (next: Draft) => void; onSave: () => void; onCancel: () => void }) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (valid(draft) && !busy) onSave();
  };
  const toggleDay = (day: number) => set({ weekdays: draft.weekdays.includes(day) ? draft.weekdays.filter((d) => d !== day) : [...draft.weekdays, day] });
  return (
    <form className={subs.form} onSubmit={submit} noValidate>
      <div className={subs.pair}>
        <Field label="Card or account">
          <select className={pick.input} value={draft.accountId} onChange={(e) => set({ accountId: e.target.value })}>
            <option value="">Choose…</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Field>
        <Field label="Offer name">
          <input className={pick.input} value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="5% on Swiggy" />
        </Field>
      </div>
      <Field label="Shops it applies to (words, comma separated; empty = any payment)">
        <input className={pick.input} value={draft.merchants} maxLength={400} onChange={(e) => set({ merchants: e.target.value })} placeholder="swiggy, instamart" />
      </Field>
      <div className={subs.pair}>
        <Field label="Reward is">
          <select className={pick.input} value={draft.benefitType} onChange={(e) => set({ benefitType: e.target.value as Offer["benefitType"] })}>
            {BENEFIT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label={draft.benefitType === "percent" ? "Percent" : "Amount (₹)"}>
          <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.benefitValue} onChange={(e) => set({ benefitValue: e.target.value })} />
        </Field>
        {draft.benefitType === "per_block" ? (
          <Field label="For every block of (₹)">
            <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.blockAmount} onChange={(e) => set({ blockAmount: e.target.value })} />
          </Field>
        ) : null}
        <Field label="Kind of reward">
          <select className={pick.input} value={draft.rewardUnit} onChange={(e) => set({ rewardUnit: e.target.value as Offer["rewardUnit"] })}>
            {UNITS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>
      <div className={subs.pair}>
        <Field label="Most reward on one payment (₹)">
          <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.maxBenefit} onChange={(e) => set({ maxBenefit: e.target.value })} placeholder="No limit" />
        </Field>
        <Field label="Payment at least (₹)">
          <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.minSpend} onChange={(e) => set({ minSpend: e.target.value })} placeholder="No minimum" />
        </Field>
        <Field label="Payment at most (₹)">
          <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.maxSpend} onChange={(e) => set({ maxSpend: e.target.value })} placeholder="No maximum" />
        </Field>
        <Field label="Paid by">
          <select className={pick.input} value={draft.paymentMode} onChange={(e) => set({ paymentMode: e.target.value as Offer["paymentMode"] })}>
            {MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>
      <fieldset className={styles.days}>
        <legend className={pick.label}>Only on these days (none ticked = every day)</legend>
        {DAYS.map((name, day) => (
          <label key={name} className={styles.day}>
            <input type="checkbox" checked={draft.weekdays.includes(day)} onChange={() => toggleDay(day)} /> {name}
          </label>
        ))}
      </fieldset>
      <div className={subs.pair}>
        <Field label="How many times">
          <select className={pick.input} value={draft.frequency} onChange={(e) => set({ frequency: e.target.value as Offer["frequency"] })}>
            {FREQUENCIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        {draft.frequency === "limited" ? (
          <Field label="Number of times">
            <input className={pick.input} type="number" min="1" step="1" inputMode="numeric" value={draft.maxUses} onChange={(e) => set({ maxUses: e.target.value })} />
          </Field>
        ) : null}
        <Field label="Limit per period">
          <select className={pick.input} value={draft.period} onChange={(e) => set({ period: e.target.value as Offer["period"] })}>
            {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        {draft.period === "cycle" ? (
          <Field label="Bill cycle starts on day (1-28)">
            <input className={pick.input} type="number" min="1" max="28" step="1" inputMode="numeric" value={draft.cycleDay} onChange={(e) => set({ cycleDay: e.target.value })} />
          </Field>
        ) : null}
        {draft.period !== "none" ? (
          <>
            <Field label="Times in a period">
              <input className={pick.input} type="number" min="1" step="1" inputMode="numeric" value={draft.periodMaxUses} onChange={(e) => set({ periodMaxUses: e.target.value })} placeholder="No limit" />
            </Field>
            <Field label="Most reward in a period (₹)">
              <input className={pick.input} type="number" min="0" step="0.01" inputMode="decimal" value={draft.periodMaxBenefit} onChange={(e) => set({ periodMaxBenefit: e.target.value })} placeholder="No limit" />
            </Field>
          </>
        ) : null}
      </div>
      <div className={subs.pair}>
        <Field label="Valid from">
          <input className={pick.input} type="date" value={draft.validFrom} onChange={(e) => set({ validFrom: e.target.value })} />
        </Field>
        <Field label="Valid until">
          <input className={pick.input} type="date" value={draft.validTo} onChange={(e) => set({ validTo: e.target.value })} />
        </Field>
        <Field label="Best-of group (optional)">
          <input title="Offers with the same group name never add up: only the best one counts" className={pick.input} value={draft.exclusiveGroup} maxLength={40} onChange={(e) => set({ exclusiveGroup: e.target.value })} placeholder="swiggy" />
        </Field>
      </div>
      <Field label="Note (optional)">
        <input className={pick.input} value={draft.notes} maxLength={500} onChange={(e) => set({ notes: e.target.value })} placeholder="Where the offer was read, terms to remember" />
      </Field>
      <label className={subs.help}>
        <input type="checkbox" checked={draft.verified} onChange={(e) => set({ verified: e.target.checked })} /> I checked these terms with the bank (leave unticked if you only heard them)
      </label>
      <p className={subs.help}>Offers in one best-of group never add up: only the one that gives the most counts for a payment. The reward is added as expected when a matching payment is recorded on this card, and counts as credited once the real credit arrives.</p>
      {error ? <p className={subs.error} role="status">{error}</p> : null}
      <div className={subs.actions}>
        <button type="button" className={cardStyles.secondary} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className={cardStyles.primary} disabled={busy || !valid(draft)}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

// The offers of the user's cards. Each one is a rule: a payment on the card that matches it earns an expected reward on the Rewards screen.
export default function OffersPanel() {
  const list = useApi<OffersData>(ENDPOINTS.rewards.offers, {});
  const overview = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The offer whose delete is waiting for a confirm.
  const [asking, setAsking] = useState<string | null>(null);
  const accounts = accountChoices(overview.data);
  const reload = list.reload;

  async function send(endpoint: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setError("");
    const result = await apiPost<OffersData>(endpoint, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    reload();
    return true;
  }

  async function save() {
    if (!draft) return;
    if (await send(ENDPOINTS.rewards.saveOffer, toRequest(draft))) setDraft(null);
  }

  const toggle = (o: Offer) => void send(ENDPOINTS.rewards.saveOffer, { ...toRequest(toDraft(o)), active: !o.active });
  const remove = async (o: Offer) => {
    if (await send(ENDPOINTS.rewards.deleteOffer, { id: o.id })) setAsking(null);
  };

  return (
    <Panel
      title="Card offers"
      hint="A rule per offer, like 5% on Swiggy with your HDFC card. A payment that matches it adds an expected reward by itself."
      aside={draft ? null : <button type="button" className={cardStyles.primary} onClick={() => { setError(""); setDraft({ ...EMPTY }); }}>Add offer</button>}
    >
      {draft ? <OfferForm draft={draft} accounts={accounts} busy={busy} error={error} onChange={setDraft} onSave={() => void save()} onCancel={() => { setDraft(null); setError(""); }} /> : null}
      {!draft && error ? <p className={subs.error} role="status">{error}</p> : null}
      {list.loading && !list.data ? (
        <StateMessage kind="loading" text="Loading your offers…" />
      ) : list.error || !list.data ? (
        <StateMessage kind="error" text={list.error || "The offers could not be loaded."} onRetry={reload} />
      ) : list.data.offers.length === 0 ? (
        <StateMessage kind="empty" text="No offers yet. Add the offers of your cards to see what you can expect to earn." />
      ) : (
        <ul className={styles.list}>
          {list.data.offers.map((o) => {
            const words = summary(o);
            return (
              <li key={o.id} className={`${styles.item} ${o.active ? "" : styles.dim}`}>
                <span className={styles.main}>
                  <b>{o.title}</b>
                  <small>{o.accountLabel} · {words.rule}</small>
                  {words.limits ? <small>{words.limits}</small> : null}
                  <small>
                    {o.verifyStatus === "verified" ? "Checked with the bank" : <span className={styles.warn}>To verify</span>}
                    {o.uses > 0 ? ` · earned on ${o.uses} ${o.uses === 1 ? "payment" : "payments"}` : ""}
                  </small>
                </span>
                <span className={subs.buttons}>
                  <button type="button" role="switch" aria-checked={o.active} className={subs.switch} disabled={busy} title={o.active ? "On: tap to switch off" : "Off: tap to switch on"} aria-label={`${o.title}: ${o.active ? "on" : "off"}`} onClick={() => toggle(o)}>
                    <i />
                  </button>
                  <button type="button" className={subs.icon} disabled={busy} title="Edit" aria-label={`Edit ${o.title}`} onClick={() => { setError(""); setDraft(toDraft(o)); }}><PencilIcon /></button>
                  <button type="button" className={`${subs.icon} ${subs.stop}`} disabled={busy} title="Delete" aria-label={`Delete ${o.title}`} onClick={() => setAsking(o.id)}><TrashIcon /></button>
                </span>
                {asking === o.id ? (
                  <span className={styles.confirm} role="alertdialog" aria-label={`Delete ${o.title}`}>
                    <small>Delete this offer? Rewards it already earned stay on the Rewards screen.</small>
                    <span className={subs.buttons}>
                      <button type="button" className={cardStyles.secondary} onClick={() => setAsking(null)} disabled={busy}>Cancel</button>
                      <button type="button" className={cardStyles.primary} onClick={() => void remove(o)} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
                    </span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
