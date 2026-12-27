"use client";

import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Account, Bond, Holding } from "@/lib/types";

import styles from "./AddAccountForm.module.css";
import BondFields, { bondBody, bondDraft, bondReady } from "./BondFields";

// What an account type may hold, and the unit a holding of that class is counted in (a fund in units, a metal in grams).
const CLASSES: Record<string, Array<[string, string]>> = {
  demat_equity: [["indian_equity", "Indian shares"]],
  mutual_fund: [["indian_mutual_fund", "Mutual fund"]],
  us_brokerage: [["us_equity", "US shares"], ["us_etf", "US ETF"]],
  digital_gold: [["precious_metal", "Gold"]],
  digital_silver: [["precious_metal", "Silver"]],
  bond: [["bond", "Bond"]],
};
const UNIT_OF: Record<string, string> = { bond: "unit", precious_metal: "g", indian_mutual_fund: "unit", indian_equity: "share", us_equity: "share", us_etf: "share" };
const UNIT_LABEL: Record<string, string> = { g: "grams", unit: "units", share: "shares" };

const today = () => new Date().toISOString().slice(0, 10);

interface Props {
  // The caller's investment accounts (valued by holdings).
  accounts: Account[];
  // Set to correct a holding that exists: the account, name and unit are then fixed.
  holding?: Holding;
  // The saved terms and purchase day of that holding when it is a bond.
  bond?: Bond;
  onSaved: () => void;
  onClose?: () => void;
  // Set when the page opens the form itself (from an icon elsewhere): the form then shows no button of its own.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

// Admin only. Adds a holding by hand (a mutual fund, digital gold or silver, shares the broker cannot fetch) or corrects one, with the price that values it.
export default function HoldingForm({ accounts, holding, bond, onSaved, onClose, open: controlled, onOpenChange }: Props) {
  const [openState, setOpenState] = useState(holding !== undefined);
  const open = controlled ?? openState;
  const setOpen = (value: boolean) => (onOpenChange ? onOpenChange(value) : setOpenState(value));
  const [accountId, setAccountId] = useState(holding?.accountId ?? accounts[0]?.id ?? "");
  const account = accounts.find((item) => item.id === accountId);
  const classes = CLASSES[account?.subtypeCode ?? ""] ?? [];
  const [chosenClass, setChosenClass] = useState(holding?.assetClass ?? "");
  const assetClass = holding?.assetClass ?? (classes.some(([value]) => value === chosenClass) ? chosenClass : classes[0]?.[0] ?? "");
  const unit = holding?.unit ?? UNIT_OF[assetClass] ?? "unit";
  const [name, setName] = useState(holding?.name ?? "");
  const [quantity, setQuantity] = useState(holding ? String(holding.quantity) : "");
  const [invested, setInvested] = useState(holding?.investedValue != null ? String(holding.investedValue) : "");
  const [price, setPrice] = useState(holding?.price != null ? String(holding.price) : "");
  const [asOf, setAsOf] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isBond = assetClass === "bond";
  const [draft, setDraft] = useState(() => bondDraft(bond?.terms, bond?.boughtOn));
  const ready = account !== undefined && assetClass !== "" && name.trim() !== "" && Number(quantity) > 0 && (price === "" || Number(price) > 0) && (!isBond || bondReady(draft));
  // What the BSS saves as the holding; a bond sends it inside its own save, with its terms.
  const body = {
    accountId,
    assetClass,
    name: name.trim(),
    symbol: holding?.symbol,
    unit,
    quantity: Number(quantity),
    investedValue: invested === "" ? undefined : Number(invested),
    price: price === "" ? undefined : Number(price),
    asOf: asOf === today() ? undefined : `${asOf}T12:00:00.000Z`,
  };

  function close() {
    setOpen(false);
    setError("");
    if (onClose) onClose();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    const result = isBond ? await apiPost<Bond>(ENDPOINTS.investments.bondSave, bondBody(body, draft, false)) : await apiPost<Holding>(ENDPOINTS.investments.saveHolding, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // A bond whose terms are missing or wrong is not saved: the BSS says what to fix.
    const refused = isBond ? (result.data as Bond | null) : null;
    if (refused && !refused.saved) {
      setError(refused.problems.join(" ") || "The bond could not be saved.");
      return;
    }
    close();
    onSaved();
  }

  if (!open) {
    if (controlled !== undefined) return null;
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)} aria-expanded="false" aria-controls="holding-form" disabled={accounts.length === 0}>
        {accounts.length === 0 ? "Add an investment account first" : "+ Add holding"}
      </button>
    );
  }
  const currency = account?.currency ?? "INR";
  return (
    <form id="holding-form" className={styles.form} onSubmit={save} noValidate>
      <p className={styles.title}>{holding ? `Update ${holding.symbol}` : "Add a holding by hand"}</p>
      {holding ? null : (
        <>
          <div className={styles.row}>
            <label className={styles.label} htmlFor="holding-account">Account</label>
            <select id="holding-account" className={styles.input} value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.map((item) => (
                <option key={item.id} value={item.id}>{item.bankName} · {item.accountName}</option>
              ))}
            </select>
          </div>
          {classes.length > 1 ? (
            <div className={styles.row}>
              <label className={styles.label} htmlFor="holding-class">Kind</label>
              <select id="holding-class" className={styles.input} value={assetClass} onChange={(event) => setChosenClass(event.target.value)}>
                {classes.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          ) : null}
          <div className={styles.row}>
            <label className={styles.label} htmlFor="holding-name">Name</label>
            <input id="holding-name" className={styles.input} type="text" autoComplete="off" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} autoFocus />
          </div>
        </>
      )}
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="holding-quantity">How many ({isBond ? "bonds" : UNIT_LABEL[unit] ?? unit})</label>
          <input id="holding-quantity" className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={quantity} onChange={(event) => setQuantity(event.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="holding-invested">Amount invested ({currency}, optional)</label>
          <input id="holding-invested" className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={invested} onChange={(event) => setInvested(event.target.value.replace(/[^\d.]/g, ""))} />
        </div>
      </div>
      <div className={styles.pair}>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="holding-price">Price of one {isBond ? "bond" : unit === "g" ? "gram" : unit} ({currency})</label>
          <input id="holding-price" className={styles.input} type="text" inputMode="decimal" autoComplete="off" value={price} onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="holding-day">As of</label>
          <input id="holding-day" className={styles.input} type="date" max={today()} value={asOf} onChange={(event) => setAsOf(event.target.value)} />
        </div>
      </div>
      {isBond ? <BondFields draft={draft} onChange={setDraft} name={name} onName={holding ? undefined : setName} holding={body} currency={currency} /> : null}
      <p className={styles.hint}>The price is what the holding is valued with, so it is an estimate until you enter a newer one. There is no daily price update for these yet.</p>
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
