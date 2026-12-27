"use client";

import { useCallback, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { Account, AccountsOverview, WorkflowItem, WorkflowJudge } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import styles from "./DataQualityPanel.module.css";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import UndoToast from "./UndoToast";

const REASONS: Record<string, string> = {
  possible_duplicate: "Looks like a payment you already have",
  suspicious: "Looks suspicious (for example dated in the future)",
  parse_unsure: "Not read clearly",
  balance_gap: "The bank's balance does not match Wealth's figure: something was not recorded",
};
const SOURCES: Record<string, string> = { alert: "Bank alert email", statement: "Bank statement" };

// One bank line the app was not sure about: what it is, why it was held back, and the payments it may be a copy of. The user decides; nothing is stored until they do.
// A line the reader could not place on an account asks for the account before it can be saved as a new payment.
function Item({ item, busy, accounts, onDecide }: { item: WorkflowItem; busy: boolean; accounts: Account[]; onDecide: (item: WorkflowItem, decision: "merge" | "accept" | "dismiss", accountId?: string) => void }) {
  const out = item.direction === "debit";
  const [chosen, setChosen] = useState("");
  const [judge, setJudge] = useState<WorkflowJudge | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const needsAccount = !item.accountId;
  // Asks the AI agent whether this line is the same payment as one of the candidates. It only suggests; nothing is changed until the user presses a button.
  async function ask() {
    setAsking(true);
    setAskError("");
    const response = await apiPost<WorkflowJudge>(ENDPOINTS.transactions.workflowJudge, { id: item.id });
    setAsking(false);
    if (!response.ok || !response.data) {
      setAskError(response.error);
      return;
    }
    setJudge(response.data);
  }
  const suggested = judge?.verdict === "same" ? judge.candidateId : null;
  return (
    <li className={styles.item}>
      <div className={styles.top}>
        <div className={styles.what}>
          <b>{item.description || "Bank line"}</b>
          <small>{[formatDay(item.occurredOn), item.account, SOURCES[item.source] ?? item.source].filter(Boolean).join(" · ")}</small>
        </div>
        <span className={out ? styles.out : styles.in}>{out ? "−" : "+"}{formatMoney(item.amount)}</span>
      </div>
      <p className={styles.reason}>{REASONS[item.reason] ?? item.reason}</p>
      {item.candidates.length > 0 ? (
        <div className={styles.candidates}>
          <small>It may be the same as:</small>
          <ul>
            {item.candidates.map((candidate) => (
              <li key={candidate.id} className={candidate.id === suggested ? styles.suggested : undefined}>
                {[candidate.description || candidate.category, formatDay(candidate.occurredOn), formatMoney(candidate.amount)].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {item.candidates.length > 0 ? (
        <div className={styles.ai}>
          {!judge ? (
            <button type="button" className={cardStyles.secondary} onClick={() => void ask()} disabled={busy || asking}>{asking ? "Asking the AI…" : "Ask AI"}</button>
          ) : judge.verdict ? (
            <p className={judge.verdict === "same" ? styles.aiSame : styles.aiNote} role="status">
              <b>{judge.verdict === "same" ? "AI: the same payment" : judge.verdict === "different" ? "AI: not the same payment" : "AI: not sure"}</b>
              {judge.confidence !== null ? <small> · {judge.confidence}% sure</small> : null}
              {judge.reason ? <> {judge.reason}</> : null}
            </p>
          ) : (
            <p className={styles.aiNote} role="status">{judge.note ?? "The AI could not answer."}</p>
          )}
          {askError ? <p className={styles.aiNote} role="alert">{askError}</p> : null}
        </div>
      ) : null}
      {needsAccount ? (
        <label className={styles.pick}>
          <small>{item.accountHint ? `The bank named an account ending ${item.accountHint}. Which account is it?` : "Which account is this payment on?"}</small>
          <select value={chosen} onChange={(event) => setChosen(event.target.value)} disabled={busy}>
            <option value="">Choose the bank account</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>{[account.bankName, account.accountName, account.maskedIdentifier].filter(Boolean).join(" · ")}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className={styles.actions}>
        {item.candidates.length > 0 ? (
          <button type="button" className={suggested ? cardStyles.primary : cardStyles.secondary} onClick={() => onDecide(item, "merge")} disabled={busy} title="It is a copy of a payment you already have: keep the one you have">Duplicate</button>
        ) : null}
        <button type="button" className={item.candidates.length > 0 ? cardStyles.secondary : cardStyles.primary} onClick={() => onDecide(item, "accept", chosen || undefined)} disabled={busy || (needsAccount && !chosen)} title={needsAccount && !chosen ? "Choose the bank account first" : item.candidates.length > 0 ? "Save this as a new payment as well as the one you have" : "Save this as a new payment"}>{item.candidates.length > 0 ? "Keep both" : "It is a new payment"}</button>
        <button type="button" className={cardStyles.secondary} onClick={() => onDecide(item, "dismiss")} disabled={busy} title="Leave this line out. It is not saved and is not counted">Ignore</button>
      </div>
    </li>
  );
}

// Data quality: what needs your decision. A bank line with no doubt is saved to your transactions at once; one that looks like a duplicate or fake waits here.
export default function DataQualityPanel() {
  const { data, loading, error, reload } = useApi<WorkflowItem[]>(ENDPOINTS.transactions.workflowList);
  // The user's open accounts, for a line the reader could not place: banks first, then investment accounts.
  const overview = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const accounts = [...(overview.data?.banks ?? []).flatMap((bank) => bank.accounts), ...(overview.data?.investmentAccounts ?? [])];
  const [working, setWorking] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [undo, setUndo] = useState<{ id: string; busy: boolean } | null>(null);
  const closeUndo = useCallback(() => setUndo(null), []);

  async function decide(item: WorkflowItem, decision: "merge" | "accept" | "dismiss", accountId?: string) {
    setWorking((now) => [...now, item.id]);
    setMessage(null);
    setUndo(null);
    const result = await apiPost<boolean>(ENDPOINTS.transactions.workflowDecide, accountId ? { id: item.id, decision, accountId } : { id: item.id, decision });
    setWorking((now) => now.filter((id) => id !== item.id));
    if (!result.ok) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setGone((now) => [...now, item.id]);
    if (decision === "dismiss") {
      setUndo({ id: item.id, busy: false });
      return;
    }
    setMessage({ ok: true, text: decision === "accept" ? `Saved “${item.description}” to your transactions.` : decision === "merge" ? "Kept the payment you already had." : "Ignored." });
  }

  // Undo of Ignore: the BSS sets the line back to open; nothing was saved or counted by the ignore.
  async function restore() {
    if (!undo) return;
    const id = undo.id;
    setUndo({ id, busy: true });
    const result = await apiPost<boolean>(ENDPOINTS.transactions.workflowDecide, { id, decision: "restore" });
    if (!result.ok) {
      setUndo(null);
      setMessage({ ok: false, text: result.error });
      return;
    }
    setGone((now) => now.filter((one) => one !== id));
    setUndo(null);
    reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Loading what needs your decision…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The list to review could not be loaded."} onRetry={reload} />;
  const items = data.filter((item) => !gone.includes(item.id));

  return (
    <Stack>
      <RefreshBar reload={reload} />
      <Panel
        title="Waiting for you"
        hint="Bank alerts and statements are saved to your transactions at once. Only a line that looks like a duplicate or fake, or was not read clearly, waits here."
      >
        {message ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
        {items.length === 0 ? (
          <StateMessage kind="empty" text="Nothing needs your decision." />
        ) : (
          <ul className={styles.list}>
            {items.map((item) => (
              <Item key={item.id} item={item} busy={working.includes(item.id)} accounts={accounts} onDecide={decide} />
            ))}
          </ul>
        )}
      </Panel>
      {undo ? <UndoToast text="Ignored. Undo for a few seconds." busy={undo.busy} onUndo={restore} onClose={closeUndo} /> : null}
    </Stack>
  );
}
