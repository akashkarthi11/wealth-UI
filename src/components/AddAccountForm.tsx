"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Account, AccountSubtype } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./AddAccountForm.module.css";

// bank: cash, deposits, provident fund, cards and loans (valued by balance). investment: demat, funds, digital gold and silver, US brokerage (valued by holdings).
export type AccountKind = "bank" | "investment";

const FIXED_DEPOSIT = "fixed_deposit";
const PAYOUTS = [["cumulative", "At maturity"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["yearly", "Yearly"]] as const;
const COMPOUNDING = [["simple", "Simple"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half_yearly", "Half-yearly"], ["yearly", "Yearly"]] as const;
const WORDS: Record<AccountKind, { button: string; institution: string; title: string }> = {
  bank: { button: "Add bank", institution: "Bank name", title: "Add a bank with its first account" },
  investment: { button: "Add investment", institution: "Platform or provider", title: "Add an investment account" },
};

interface Props {
  kind: AccountKind;
  // Set when the account is added inside an existing bank or platform: the name is fixed and the button says "Add account".
  institution?: string;
  onSaved: () => void;
  // Set when the page opens the form itself (from an icon elsewhere): the form then shows no button of its own.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Names already in use, offered while the bank name is typed: picking one adds the account to that bank.
  institutions?: string[];
}

// Admin only (the BSS refuses anyone else). A bank has no record of its own: it exists once it has an account, so adding a bank adds its first account.
export default function AddAccountForm({ kind, institution, onSaved, open: controlled, onOpenChange, institutions }: Props) {
  const [openState, setOpenState] = useState(false);
  const open = controlled ?? openState;
  const setOpen = (value: boolean) => (onOpenChange ? onOpenChange(value) : setOpenState(value));
  const { data: subtypes } = useApi<AccountSubtype[]>(ENDPOINTS.accounts.subtypes);
  const [bank, setBank] = useState("");
  const [type, setType] = useState("");
  const [name, setName] = useState("");
  const [last, setLast] = useState("");
  const [currency, setCurrency] = useState("");
  const [principal, setPrincipal] = useState("");
  const [bookedOn, setBookedOn] = useState("");
  const [maturityOn, setMaturityOn] = useState("");
  const [payout, setPayout] = useState("cumulative");
  const [compounding, setCompounding] = useState("quarterly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const wanted = kind === "bank" ? "balance" : "holdings";
  const choices = (subtypes ?? []).filter((subtype) => subtype.valuation === wanted);
  const chosen = type || choices[0]?.code || "";
  const fd = chosen === FIXED_DEPOSIT;
  const shownCurrency = currency || (chosen === "us_brokerage" ? "USD" : "INR");
  const institutionName = institution ?? bank.trim();
  const ready = institutionName !== "" && name.trim() !== "" && chosen !== "" && (!fd || principal === "" || Number(principal) > 0);

  function close() {
    setOpen(false);
    setError("");
    setBank("");
    setName("");
    setLast("");
    setPrincipal("");
    setBookedOn("");
    setMaturityOn("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = { subtype: chosen, institution: institutionName, name: name.trim(), currency: shownCurrency };
    if (last.trim()) body.maskedIdentifier = last.trim();
    if (fd && (principal || bookedOn || maturityOn)) {
      body.fdTerms = {
        ...(principal ? { principal: Number(principal) } : {}),
        ...(bookedOn ? { bookedOn } : {}),
        ...(maturityOn ? { maturityOn } : {}),
        payout,
        compounding,
      };
    }
    const result = await apiPost<Account>(ENDPOINTS.accounts.create, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    close();
    onSaved();
  }

  const words = WORDS[kind];
  const id = `add-${kind}-${(institution ?? "new").replace(/\W+/g, "-")}`;
  if (!open) {
    if (controlled !== undefined) return null;
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false" aria-controls={id}>
        + {institution ? "Add account" : words.button}
      </button>
    );
  }
  return (
    <form id={id} className={styles.form} onSubmit={save} noValidate>
      <p className={styles.title}>{institution ? `Add an account to ${institution}` : words.title}</p>
      {institution ? null : (
        <div className={styles.row}>
          <label className={styles.label} htmlFor={`${id}-bank`}>{words.institution}</label>
          <input id={`${id}-bank`} className={styles.input} type="text" autoComplete="off" maxLength={80} value={bank} onChange={(event) => setBank(event.target.value)} list={institutions?.length ? `${id}-banks` : undefined} autoFocus />
          {institutions?.length ? <datalist id={`${id}-banks`}>{institutions.map((name) => <option key={name} value={name} />)}</datalist> : null}
        </div>
      )}
      <div className={styles.row}>
        <label className={styles.label} htmlFor={`${id}-type`}>Type</label>
        <select id={`${id}-type`} className={styles.input} value={chosen} onChange={(event) => setType(event.target.value)}>
          {choices.map((subtype) => (
            <option key={subtype.code} value={subtype.code}>{subtype.label}</option>
          ))}
        </select>
      </div>
      <div className={styles.row}>
        <label className={styles.label} htmlFor={`${id}-name`}>Account name</label>
        <input id={`${id}-name`} className={styles.input} type="text" autoComplete="off" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor={`${id}-last`}>Last digits (optional)</label>
          <input id={`${id}-last`} className={styles.input} type="text" inputMode="numeric" autoComplete="off" maxLength={20} value={last} onChange={(event) => setLast(event.target.value)} />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor={`${id}-currency`}>Currency</label>
          <select id={`${id}-currency`} className={styles.input} value={shownCurrency} onChange={(event) => setCurrency(event.target.value)}>
            <option value="INR">Rupees (INR)</option>
            <option value="USD">US dollars (USD)</option>
          </select>
        </div>
      </div>
      {fd ? (
        <>
          <div className={styles.pair}>
            <div className={styles.row}>
              <label className={styles.label} htmlFor={`${id}-principal`}>Amount deposited</label>
              <input id={`${id}-principal`} className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={principal} onChange={(event) => setPrincipal(event.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <div className={styles.row}>
              <label className={styles.label} htmlFor={`${id}-payout`}>Interest paid</label>
              <select id={`${id}-payout`} className={styles.input} value={payout} onChange={(event) => setPayout(event.target.value)}>
                {PAYOUTS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.pair}>
            <div className={styles.row}>
              <label className={styles.label} htmlFor={`${id}-booked`}>Booked on</label>
              <input id={`${id}-booked`} className={styles.input} type="date" value={bookedOn} onChange={(event) => setBookedOn(event.target.value)} />
            </div>
            <div className={styles.row}>
              <label className={styles.label} htmlFor={`${id}-maturity`}>Matures on</label>
              <input id={`${id}-maturity`} className={styles.input} type="date" value={maturityOn} onChange={(event) => setMaturityOn(event.target.value)} />
            </div>
          </div>
          <div className={styles.row}>
            <label className={styles.label} htmlFor={`${id}-compounding`}>Interest added</label>
            <select id={`${id}-compounding`} className={styles.input} value={compounding} onChange={(event) => setCompounding(event.target.value)}>
              {COMPOUNDING.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </>
      ) : null}
      {kind === "investment" ? <p className={styles.hint}>An investment is valued by what it holds. After adding it, its holdings are added separately.</p> : null}
      <div className={styles.actions}>
        {error ? <span className={styles.error} role="alert">{error}</span> : <span />}
        <span className={styles.buttons}>
          <button type="button" className={styles.secondary} onClick={close} disabled={busy}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={!ready || busy}>{busy ? "Saving…" : "Save"}</button>
        </span>
      </div>
    </form>
  );
}
