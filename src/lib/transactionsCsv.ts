import type { Transaction } from "./types";

// One CSV cell: formula starters get a leading quote, then quotes, commas and line breaks are escaped.
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// The rows as a UTF-8 CSV with a byte order mark and a TOTAL row; debit is money out, credit is money in, transfers and own payments are left out of the sums.
export function transactionsCsv(items: Transaction[], kindLabel: (kind: Transaction["kind"]) => string): string {
  const head = ["Date", "Account", "Description", "Kind", "Debit", "Credit", "Category", "Status", "Reference"];
  let debits = 0;
  let credits = 0;
  const rows: Array<Array<string | number>> = items.map((row) => {
    const credit = row.kind === "income";
    const counted = !row.inactive;
    if (counted && credit) credits += row.amount;
    else if (counted && row.kind !== "transfer" && row.kind !== "own_payment") debits += row.amount;
    return [row.occurredOn, row.account, row.description, kindLabel(row.kind), credit ? "" : row.amount, credit ? row.amount : "", row.category, row.reviewStatus ?? "", row.externalRef ?? row.id];
  });
  rows.push(["TOTAL", "", "", "", Math.round(debits * 100) / 100, Math.round(credits * 100) / 100, "", "", ""]);
  return "﻿" + [head, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
