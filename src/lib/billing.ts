// Bill date and due date of a card or loan: how a day of the month and the days left are said.
const IST_DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 86_400_000;

// 1 -> "1st", 22 -> "22nd", 13 -> "13th"
export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

// Whole days from today (India time) to a YYYY-MM-DD day; 0 = today, negative = past.
export function daysUntil(day: string): number {
  const today = IST_DAY.format(new Date());
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

// The YYYY-MM-DD day that is `offset` days from today (India time).
export function dayFromToday(offset: number): string {
  return new Date(Date.parse(`${IST_DAY.format(new Date())}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
}

export function inDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}
