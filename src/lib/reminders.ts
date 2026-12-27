import { formatDay, formatMoney } from "@/lib/format";
import type { Person } from "@/lib/types";

// A reminder goes to a person who owes money and whose number is saved.
export const canRemind = (person: Person): boolean => person.owed > 0 && person.status === "open" && !person.hidden;

// What is typed becomes +<country code><number>: 10 digits get +91, 0 + 10 digits and 91 + 10 digits too; anything else is left for the server to check.
export function mobileForSave(text: string): string {
  const cleaned = text.replace(/[\s\-()]/g, "");
  if (cleaned === "" || cleaned.startsWith("+")) return cleaned;
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^0\d{10}$/.test(cleaned)) return `+91${cleaned.slice(1)}`;
  if (/^91\d{10}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

// The short polite message: who, how much, and the due day when there is one.
export function reminderText(person: Person): string {
  const due = person.dueOn ? ` (due ${formatDay(person.dueOn)})` : "";
  return `Hi ${person.name}, a friendly reminder that ${formatMoney(person.owed)} is still pending${due}. If you have already paid, please ignore this message. Thank you!`;
}

// wa.me wants the number as digits only.
export const whatsappUrl = (mobile: string, text: string): string => `https://wa.me/${mobile.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const smsUrl = (mobile: string, text: string): string => `sms:${mobile.replace(/[^\d+]/g, "")}?body=${encodeURIComponent(text)}`;

export type Channel = "whatsapp" | "sms";

// WhatsApp opens in its own tab or app; the SMS app replaces nothing on this page, so both are opened as a new window and the queue stays here.
export function openReminder(channel: Channel, person: Person): void {
  if (!person.mobile) return;
  const text = reminderText(person);
  if (channel === "whatsapp") {
    window.open(whatsappUrl(person.mobile, text), "_blank", "noopener");
    return;
  }
  window.location.href = smsUrl(person.mobile, text);
}
