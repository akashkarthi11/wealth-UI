// Interest helpers for the screen: the previews and the example sentence of the set-up sheet. The nightly job in the BSS does the real arithmetic; these only describe a choice.
import { formatDay, formatMoney } from "./format";

export const FREQUENCIES: { value: string; label: string; hint: string }[] = [
  { value: "daily", label: "Every day", hint: "Added every day · Slice, Atom" },
  { value: "monthly", label: "Every month", hint: "At each month end" },
  { value: "bimonthly", label: "Every 2 months", hint: "Once in 2 months" },
  { value: "quarterly", label: "Every 3 months", hint: "Most banks · 4 times a year" },
  { value: "half_yearly", label: "Every 6 months", hint: "Twice a year" },
  { value: "yearly", label: "Every year", hint: "Once a year" },
];
export const FREQUENCY_WORD: Record<string, string> = {
  daily: "paid daily",
  monthly: "paid monthly",
  bimonthly: "paid every 2 months",
  quarterly: "paid quarterly",
  half_yearly: "paid every 6 months",
  yearly: "paid yearly",
  on_maturity: "paid at maturity",
};
export const FD_PAYOUTS: { value: string; label: string; hint: string }[] = [
  { value: "cumulative", label: "Added to the deposit", hint: "Grows and is paid at maturity" },
  { value: "monthly", label: "Paid out every month", hint: "Into your savings account" },
  { value: "quarterly", label: "Paid out every 3 months", hint: "Into your savings account" },
  { value: "yearly", label: "Paid out every year", hint: "Into your savings account" },
];
export const FD_PAYOUT_WORD: Record<string, string> = {
  cumulative: "added to the deposit, paid at maturity",
  monthly: "paid out monthly",
  quarterly: "paid out every 3 months",
  yearly: "paid out yearly",
};
export const MONTHS: Record<string, number> = { monthly: 1, bimonthly: 2, quarterly: 3, half_yearly: 6, yearly: 12 };
const FD_EVERY: Record<string, string> = { monthly: "every month", quarterly: "every 3 months", yearly: "every year" };
const DAY_MS = 86_400_000;
const DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// day + n calendar months (the day is kept, or cut to the month's last day).
export function addMonths(day: string, n: number): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7)) - 1 + n;
  const d = Number(day.slice(8, 10));
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return iso(Date.UTC(yy, mm, Math.min(d, last)));
}

// The last day of the period that holds `day`, counted from the period start (the "next payment" line); null when there is none.
export function nextPay(anchor: string, months: number | undefined, day: string): string | null {
  if (!months || !DAY_SHAPE.test(anchor)) return null;
  let i = 0;
  while (addMonths(anchor, (i + 1) * months) <= day && i < 600) i++;
  const end = iso(utc(addMonths(anchor, (i + 1) * months)) - DAY_MS);
  return end < day ? null : end;
}

export interface FdForm {
  principal: string;
  booked: string;
  maturity: string;
  payout: string;
  simple: boolean;
}

// What a deposit pays each time, and what it is worth at maturity (cumulative: compounded every quarter, or simple).
export function fdFigures(ratePercent: string, f: FdForm): { perPay: number; maturity: number | null; interest: number | null } | null {
  const p = Number(f.principal);
  const r = Number(ratePercent) / 100;
  if (!(p > 0) || !(r > 0)) return null;
  const days = DAY_SHAPE.test(f.booked) && DAY_SHAPE.test(f.maturity) ? Math.round((utc(f.maturity) - utc(f.booked)) / DAY_MS) : 0;
  const perPay = ({ monthly: p * r / 12, quarterly: p * r / 4, yearly: p * r } as Record<string, number>)[f.payout] ?? 0;
  const quarter = 91.3125;
  const maturity = days > 0 ? (f.simple ? p * (1 + (r * days) / 365) : p * Math.pow(1 + r / 4, Math.floor(days / quarter)) * (1 + r * ((days % quarter) / 365))) : null;
  return { perPay, maturity, interest: maturity != null ? maturity - p : null };
}

export interface SheetForm {
  ratePercent: string;
  frequency: string;
  recordMode: string;
  anchor: string;
  fd: boolean;
  fdForm: FdForm;
  payoutLabel: string;
}

// One plain sentence about the whole set-up, shown at the bottom of the sheet while choosing.
export function exampleSentence(f: SheetForm, today: string): string {
  const pct = Number(f.ratePercent);
  if (!(pct > 0)) return "Enter the rate per year to see what it earns.";
  if (f.fd) {
    const x = fdFigures(f.ratePercent, f.fdForm);
    if (!x) return "Enter the deposit amount to see what it earns.";
    if (f.fdForm.payout === "cumulative") {
      return x.maturity != null
        ? `At maturity on ${formatDay(f.fdForm.maturity)} the deposit is worth about ${formatMoney(x.maturity)} (${formatMoney(x.interest)} interest).`
        : "Enter the start and maturity dates to see what it is worth at maturity.";
    }
    return `About ${formatMoney(x.perPay)} is paid ${FD_EVERY[f.fdForm.payout] ?? ""}${f.payoutLabel ? ` into ${f.payoutLabel}` : ""}, and that account's balance goes up by it.`;
  }
  const perDay = (100000 * pct) / 100 / 365;
  if (f.frequency === "daily") {
    return `On ₹1,00,000: about ${formatMoney(perDay)} a day, shown as ${f.recordMode === "day" ? "a new entry every day." : "one entry for the month that grows every night."}`;
  }
  const months = MONTHS[f.frequency];
  const next = nextPay(f.anchor, months, today);
  return `On ₹1,00,000: about ${formatMoney(perDay)} a day; about ${formatMoney(perDay * 30.4 * (months ?? 1))} is paid every ${months === 1 ? "month" : `${months} months`}${next ? `, next on ${formatDay(next)}` : ""}.`;
}
