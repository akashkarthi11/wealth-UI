"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { ClaudeWork, ClaudeWorkItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Panel from "./Panel";
import StateMessage from "./StateMessage";
import styles from "./ClaudeWorkPanel.module.css";

const HINT =
  "The work given to Claude agents and where each piece stands. An agent takes one waiting item, does it and writes the answer back. " +
  "An item that says stalled was taken by an agent that stopped answering; it is picked up again until its attempts are used.";
const REFRESH_MS = 15000;
const INSTRUCTION_MAX = 1000;

const STATUS_LABEL: Record<ClaudeWorkItem["status"], string> = { pending: "Waiting", running: "Running", stalled: "Stalled", done: "Done", failed: "Failed" };

const duration = (seconds: number): string => {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

// Settings > Claude work (admin, read only): counts, the agents working now with what each is doing, and the newest work items.
export default function ClaudeWorkPanel() {
  const { data, loading, error, reload } = useApi<ClaudeWork>(ENDPOINTS.claudeWork.list, {});
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !instruction.trim()) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<ClaudeWorkItem>(ENDPOINTS.claudeWork.add, { instruction: instruction.trim() });
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: "Added. An agent starts it when it takes the next waiting item." });
      setInstruction("");
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  useEffect(() => {
    const timer = window.setInterval(reload, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading Claude work…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Claude work could not be loaded."} onRetry={reload} />;

  const cards: { label: string; value: number; tone: string }[] = [
    { label: "Agents working", value: data.agentsWorking, tone: styles.run },
    { label: "Waiting", value: data.pending, tone: "" },
    { label: "Done in 24 h", value: data.doneLast24h, tone: styles.ok },
    { label: "Done in all", value: data.done, tone: styles.ok },
    { label: "Failed", value: data.failed, tone: data.failed > 0 ? styles.bad : "" },
    { label: "Stalled", value: data.stalled, tone: data.stalled > 0 ? styles.bad : "" },
  ];

  return (
    <Panel title="Claude work" hint={HINT} aside={<button type="button" className={styles.refresh} onClick={reload}>Refresh</button>}>
      <ul className={styles.cards}>
        {cards.map((card) => (
          <li key={card.label} className={`${styles.card} ${card.tone}`}>
            <b>{card.value}</b>
            <span>{card.label}</span>
          </li>
        ))}
      </ul>

      <h3 className={styles.group}>Add work</h3>
      <form className={styles.form} onSubmit={add}>
        <textarea
          className={styles.input}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="What should the agent do? For example: count the failed Gmail imports this week and list the banks."
          maxLength={INSTRUCTION_MAX}
          rows={3}
          aria-label="Work for the agent"
        />
        <div className={styles.formRow}>
          <small className={styles.count}>{instruction.length} / {INSTRUCTION_MAX}</small>
          <button type="submit" className={styles.submit} disabled={busy || !instruction.trim()}>{busy ? "Adding…" : "Add work"}</button>
        </div>
        {message ? <p className={message.ok ? styles.ok : styles.bad} role="status">{message.text}</p> : null}
      </form>

      <h3 className={styles.group}>Working now ({data.agentsWorking})</h3>
      {data.agents.length === 0 ? <p className={styles.empty}>No agent is working. A waiting item starts when an agent takes it.</p> : null}
      <ul className={styles.list}>
        {data.agents.map((agent) => (
          <li key={agent.itemId} className={styles.row}>
            <span className={styles.who}>
              <b>{agent.name}</b>
              <small>{agent.instruction || "No instruction"}</small>
            </span>
            <span className={styles.when}>{duration(agent.runningSeconds)}</span>
          </li>
        ))}
      </ul>

      <h3 className={styles.group}>Work ({data.items.length} newest)</h3>
      {data.items.length === 0 ? <p className={styles.empty}>No work has been given to an agent yet.</p> : null}
      <ul className={styles.list}>
        {data.items.map((item) => (
          <li key={item.id}>
            <details className={styles.item}>
              <summary className={styles.summary}>
                <span className={styles.who}>
                  <b>{item.instruction || "No instruction"}</b>
                  <small>
                    {item.worker ? `${item.worker} · ` : ""}
                    {item.status === "done" || item.status === "failed" ? `finished ${formatStamp(item.finishedAt)}` : `asked ${formatStamp(item.createdAt)}`}
                  </small>
                </span>
                <span className={`${styles.badge} ${styles[item.status]}`}>{STATUS_LABEL[item.status]}</span>
              </summary>
              <dl className={styles.detail}>
                <dt>Asked by</dt>
                <dd>{item.requestedBy || "—"}</dd>
                <dt>Asked</dt>
                <dd>{formatStamp(item.createdAt) || "—"}</dd>
                <dt>Started</dt>
                <dd>{formatStamp(item.startedAt) || "—"}</dd>
                <dt>Finished</dt>
                <dd>{formatStamp(item.finishedAt) || "—"}</dd>
                <dt>Attempts</dt>
                <dd>{item.attempts}</dd>
              </dl>
              {item.result ? <pre className={styles.text}>{item.result}</pre> : null}
              {item.error ? <pre className={`${styles.text} ${styles.bad}`}>{item.error}</pre> : null}
            </details>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
