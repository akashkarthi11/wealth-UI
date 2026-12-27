"use client";

import { useState } from "react";

import { looksLikeInvestment, type CategoryRow } from "@/lib/categories";
import { formatMoney } from "@/lib/format";

import CategoryActions from "./CategoryActions";
import styles from "./Category.module.css";

// Spending categories whose name says investment, each with a button that moves it to Investments. A suggestion: nothing moves until the button is pressed.
export default function CategoryHints({ rows, empty, onDone }: { rows: CategoryRow[]; empty: boolean; onDone: (message: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const hints = looksLikeInvestment(rows);
  if (hints.length === 0) return null;
  return (
    <div className={styles.suggest}>
      <p>{empty ? "These Spending categories look like investments:" : "Still under Spending, though the name says investment:"}</p>
      {hints.map((hint) => (
        <div key={hint.key} className={styles.suggestRow}>
          <span><b>{hint.label}</b> · {hint.count} {hint.count === 1 ? "payment" : "payments"} · {formatMoney(hint.amount)}</span>
          <button type="button" className={styles.manage} aria-expanded={open === hint.key} onClick={() => setOpen(open === hint.key ? null : hint.key)}>
            {open === hint.key ? "Close" : "Move to Investments"}
          </button>
          {open === hint.key ? (
            <div className={styles.suggestForm}>
              <CategoryActions
                row={hint}
                start="move"
                siblings={rows.filter((other) => other.kind === "expense" && other.key !== hint.key && !other.none && !other.locked)}
                across={rows.filter((other) => other.kind === "investment")}
                onDone={(message) => { setOpen(null); onDone(message); }}
              />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
