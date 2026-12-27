"use client";

import { useState } from "react";

import type { OpenBankRate, OpenRateSlab } from "@/lib/types";
import OpenFrame from "./OpenFrame";
import styles from "./OpenBankRates.module.css";

const PICKS = [10_000, 100_000, 500_000, 1_000_000];
const MAX_DIGITS = 9;
const PAID: Record<string, string> = { daily: "every day", monthly: "every month", bimonthly: "every 2 months", quarterly: "every 3 months", half_yearly: "every 6 months", yearly: "once a year" };

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const words = (n: number) => (n >= 10_000_000 ? `₹${n / 10_000_000} crore` : n >= 100_000 ? `₹${n / 100_000} lakh` : rupees(n));
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Each part of the balance earns its own step's rate. Null when the balance is over the last step the bank's row covers.
function yearly(slabs: OpenRateSlab[], balance: number): number | null {
  let from = 0;
  let sum = 0;
  for (const slab of slabs) {
    const to = slab.upTo ?? Infinity;
    sum += (Math.max(0, Math.min(balance, to) - from) * slab.percent) / 100;
    if (balance <= to) return sum;
    from = to;
  }
  return null;
}

function step(slabs: OpenRateSlab[], i: number): string {
  const from = i ? slabs[i - 1].upTo : null;
  const to = slabs[i].upTo;
  if (from === null) return to === null ? "Any balance" : `Up to ${words(to)}`;
  return to === null ? `Above ${words(from)}` : `${words(from)} to ${words(to)}`;
}

export default function OpenBankRates({ rates, embed = false }: { rates: OpenBankRate[]; embed?: boolean }) {
  const [balance, setBalance] = useState(100_000);
  const rows = rates.map((rate) => ({ ...rate, earns: yearly(rate.slabs, balance) })).sort((a, b) => (b.earns ?? -1) - (a.earns ?? -1) || a.bank.localeCompare(b.bank));
  const top = Math.max(1, ...rows.map((row) => row.earns ?? 0));

  return (
    <OpenFrame title="Bank Interest Rates" embed={embed}>
      <p className={styles.sub}>Savings account rates, taken from each bank&apos;s own page.</p>
      {rows.length === 0 ? (
        <p className={styles.empty}>The rates cannot be shown now. Please try again later.</p>
      ) : (
        <>
          <section className={styles.ask}>
            <label htmlFor="balance">Money in your account</label>
            <div className={styles.field}>
              <span aria-hidden="true">₹</span>
              <input id="balance" inputMode="numeric" autoComplete="off" value={balance ? balance.toLocaleString("en-IN") : ""} placeholder="0" onChange={(e) => setBalance(Number(e.target.value.replace(/\D/g, "").slice(0, MAX_DIGITS)))} />
            </div>
            <div className={styles.picks}>
              {PICKS.map((pick) => (
                <button key={pick} type="button" aria-pressed={pick === balance} onClick={() => setBalance(pick)}>
                  {words(pick)}
                </button>
              ))}
            </div>
          </section>
          <ul className={styles.list}>
            {rows.map((row) => (
              <li key={row.bank}>
                <div className={styles.head}>
                  <h2>{row.bank}</h2>
                  <p>{row.earns === null ? "Not worked out for this balance" : <><b>{rupees(row.earns)}</b> a year</>}</p>
                </div>
                <div className={styles.track} aria-hidden="true">
                  <i style={{ width: `${((row.earns ?? 0) / top) * 100}%` }} />
                </div>
                <dl>
                  {row.slabs.map((slab, i) => (
                    <div key={i}>
                      <dt>{step(row.slabs, i)}</dt>
                      <dd>{slab.percent.toFixed(2)}%</dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.foot}>
                  {row.paid && PAID[row.paid] ? <span>Paid {PAID[row.paid]}</span> : null}
                  <span>Checked {day(row.checkedOn)}</span>
                  <a href={row.url} target="_blank" rel="noopener noreferrer">
                    Bank&apos;s page
                  </a>
                </p>
              </li>
            ))}
          </ul>
          <p className={styles.note}>
            The yearly amount is an estimate, before tax, for a balance that stays the same all year. When a bank has steps, each part of the balance earns its own rate. Only banks whose page we can read and check are listed, so many banks are missing. Rates change: look at the bank&apos;s page before you decide. This page is for learning, not advice.
          </p>
        </>
      )}
    </OpenFrame>
  );
}
