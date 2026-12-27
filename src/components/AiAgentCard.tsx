"use client";

import { ReactNode, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import type { Provider } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./ConnectionCard.module.css";
import agentStyles from "./AiAgentCard.module.css";
import { AGENT_CHOICE_PREFIX, sameAddress, switchAgent } from "./ProviderCard";
import StateMessage from "./StateMessage";

const IN_USE = "ai-agent";

// Environment config: which AI agent the BSS calls. The agents are the ai-agent-* rows of Connections (Vercel, Render, any added there); "Use this agent" puts one in use.
export default function AiAgentCard({ children }: { children?: ReactNode }) {
  const { data, loading, error, reload } = useApi<Provider[]>(ENDPOINTS.admin.providersList, {});
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the AI agent…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The AI agent setting could not be loaded."} onRetry={reload} /></div>;

  const inUse = data.find((row) => row.provider === IN_USE);
  const agents = data.filter((row) => row.provider.startsWith(AGENT_CHOICE_PREFIX));
  const status = !inUse || !inUse.enabled ? { text: "Off", tone: styles.down } : inUse.status === "ok" ? { text: "Working", tone: styles.up } : inUse.status === "failed" ? { text: "Failed", tone: styles.down } : { text: "Not tested", tone: "" };
  const current = inUse ? agents.find((agent) => sameAddress(agent.baseUrl, inUse.baseUrl)) : undefined;

  async function use(agent: Provider) {
    if (!inUse) return;
    setBusy(agent.provider);
    setMessage(null);
    const result = await switchAgent(inUse, agent);
    setBusy("");
    setMessage(result.ok ? { ok: true, text: `Now using ${agent.label}. Press Test connection to check it.` } : { ok: false, text: result.error });
    reload();
  }

  async function test() {
    setBusy("test");
    setMessage(null);
    const result = await apiPost<Provider>(ENDPOINTS.admin.providersTest, { provider: IN_USE });
    setBusy("");
    setMessage(result.ok ? (result.data?.status === "ok" ? { ok: true, text: "Connected: the agent answered." } : { ok: false, text: "Failed: the agent did not accept the request. Check the address and the key." }) : { ok: false, text: result.error });
    reload();
  }

  return (
    <section className={`${styles.item} ${open ? styles.open : ""}`}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls="ai-agent-panel" onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>BSS to AI agent</b>
            <small>{current ? current.label : "Where the BSS calls"}</small>
          </span>
          <span className={styles.value}>{inUse?.baseUrl ?? "Not set"}</span>
          <span className={`${styles.status} ${status.tone}`}>{status.text}</span>
          <span className={styles.edit}>{open ? "Close" : "Edit"}</span>
        </button>
        <span className={styles.switchSpacer} aria-hidden="true" />
      </div>
      <div id="ai-agent-panel" hidden={!open}>
        <div className={styles.body}>
          {!inUse ? <p className={agentStyles.hint}>No AI agent is set yet. Add one under Connections (name it starting with “AI agent”).</p> : null}
          <div className={agentStyles.list}>
            {agents.map((agent) => {
              const using = Boolean(inUse && inUse.enabled && sameAddress(agent.baseUrl, inUse.baseUrl));
              return (
                <div key={agent.provider} className={`${agentStyles.agent} ${using ? agentStyles.agentInUse : ""}`}>
                  <span className={agentStyles.agentName}>
                    <b>{agent.label}</b>
                    <small>{agent.baseUrl}</small>
                  </span>
                  {using ? (
                    <span className={`${styles.status} ${styles.up}`}>In use</span>
                  ) : (
                    <button type="button" className={styles.secondary} onClick={() => void use(agent)} disabled={Boolean(busy) || !agent.keySet || !inUse} title={agent.keySet ? "Make the BSS use this AI agent" : "Save a key for this agent first, under Connections"}>
                      {busy === agent.provider ? "Switching…" : "Use this agent"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className={styles.actions}>
            {message ? <span className={message.ok ? styles.ok : styles.error} role="status">{message.text}</span> : <span />}
            <span className={styles.buttons}>
              <button type="button" className={styles.secondary} onClick={() => void test()} disabled={Boolean(busy) || !inUse}>{busy === "test" ? "Testing…" : "Test connection"}</button>
            </span>
          </div>
          <p className={agentStyles.hint}>Add another agent, or change an address or key, under Settings &gt; Connections: name it starting with “AI agent”, then come back here to use it.</p>
        </div>
        {children}
      </div>
    </section>
  );
}
