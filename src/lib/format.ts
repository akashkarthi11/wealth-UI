// Display formatting in one place. Dates are YYYY-MM-DD strings from the API and are shown in Indian English.

const MONTH_FORMAT = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const parse = (day: string | null | undefined): Date | null => {
  if (!day) return null;
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatMonth = (day: string | null | undefined): string => {
  const date = parse(day);
  return date ? MONTH_FORMAT.format(date) : "No date";
};

const MONTH_SHORT_FORMAT = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

// "2026-11" as "Nov 26".
export const formatMonthShort = (month: string | null | undefined): string => {
  const date = parse(month ? `${month.slice(0, 7)}-01` : null);
  return date ? MONTH_SHORT_FORMAT.format(date) : month ?? "";
};

// How a date is shown: the user's choice in My profile (short 27 Nov 2026, numeric 27/11/2026, iso 2026-11-27). The app frame sets it once for the signed-in user.
export type DateStyle = "short" | "numeric" | "iso";
let dateStyle: DateStyle = "short";
export const setDateStyle = (style: string | null | undefined): void => {
  dateStyle = style === "numeric" || style === "iso" ? style : "short";
};
const NUMERIC_DAY = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const ISO_DAY = new Intl.DateTimeFormat("sv-SE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export const formatDay = (day: string | null | undefined): string => {
  const date = parse(day);
  if (!date) return "";
  return dateStyle === "numeric" ? NUMERIC_DAY.format(date) : dateStyle === "iso" ? ISO_DAY.format(date) : DAY_FORMAT.format(date);
};

// "sourceName" or "source_name" to "Source name".
export const humanKey = (key: string): string => {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

const MONEY_FORMATS = new Map<string, Intl.NumberFormat>();

// Money with the currency symbol and Indian digit grouping (₹1,26,297.54); other currencies keep their own symbol.
export const MASKED_MONEY = "₹ ••••";
let moneyMasked = false;
// Set by the privacy provider; every money string below then shows the mask.
export const setMoneyMasked = (masked: boolean): void => {
  moneyMasked = masked;
};
export const isMoneyMasked = (): boolean => moneyMasked;

export const formatMoney = (amount: number | null | undefined, currency = "INR"): string => {
  if (amount === null || amount === undefined) return "—";
  if (moneyMasked) return MASKED_MONEY;
  let format = MONEY_FORMATS.get(currency);
  if (!format) {
    format = new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    MONEY_FORMATS.set(currency, format);
  }
  return format.format(amount);
};

// The same without a ".00" tail: whole rupees read shorter on a card.
export const formatWhole = (amount: number | null | undefined): string => formatMoney(amount).replace(/\.00$/, "");

const STAMP_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// A timestamp from the API (ISO) in Indian time.
const TIME_PART = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const NUMERIC_PART = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" });
const ISO_PART = new Intl.DateTimeFormat("sv-SE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" });

export const formatStamp = (stamp: string | null | undefined): string => {
  if (!stamp) return "";
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return "";
  if (dateStyle === "short") return STAMP_FORMAT.format(date);
  return `${(dateStyle === "numeric" ? NUMERIC_PART : ISO_PART).format(date)}, ${TIME_PART.format(date)}`;
};

export const MASKED_FIGURE = "••••";
// A non-money figure (quantity, absolute gain) shown as the mask while hiding balances.
export const maskFigure = (text: string): string => (moneyMasked ? MASKED_FIGURE : text);

const GB = 1024 * 1024 * 1024;

// A file size as the Relax screens show it: GB with two decimals, smaller files in whole MB.
export const formatBytes = (bytes: number): string => (bytes >= GB ? `${(bytes / GB).toFixed(2)} GB` : `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`);
