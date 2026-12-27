"use client";

import { ReactNode, useId, useState } from "react";

import { CONN_ACTION, CONN_TEXT, type ConnState } from "@/lib/connectionState";
import { formatStamp } from "@/lib/format";

import cardStyles from "./ConnectionCard.module.css";
import Panel from "./Panel";
import styles from "./ConnectionPanel.module.css";

const GLYPH: Record<ConnState, string> = { connected: "✓", attention: "!", none: "○" };

interface ConnectionPanelProps {
  title: string;
  hint: string;
  // Undefined while loading: no chip.
  state?: ConnState;
  syncedAt?: string | null;
  // The one primary action. Left out: it opens and closes the body. null: no action.
  action?: { label: string; onClick: () => void } | null;
  // Keeps the body open (a question or a one-time code must not be hidden).
  keepOpen?: boolean;
  // Mounts the body only while it is shown (for bodies that load data of their own).
  lazy?: boolean;
  // Shown under the heading while the body is closed.
  message?: { ok: boolean; text: string } | null;
  children: ReactNode;
}

// One connection as a row: status chip (icon and text), last sync, one primary action. The body starts closed and opens on a click.
export default function ConnectionPanel({ title, hint, state, syncedAt, action, keepOpen = false, lazy = false, message, children }: ConnectionPanelProps) {
  const [override, setOverride] = useState<boolean | null>(null);
  const bodyId = useId();
  const shown = keepOpen || (override ?? false);
  const toggle = () => setOverride(!shown);
  const label = shown ? "Hide" : state ? CONN_ACTION[state] : "Show";
  const tone = state === "connected" ? styles.up : state === "attention" ? styles.down : "";
  return (
    <Panel
      title={title}
      hint={hint}
      aside={
        <div className={styles.aside}>
          <div className={styles.top}>
            {state ? <span className={`${styles.chip} ${tone}`}><span aria-hidden="true">{GLYPH[state]}</span>{CONN_TEXT[state]}</span> : null}
            {action === null ? null : action ? (
              <button type="button" className={state === "connected" ? cardStyles.secondary : cardStyles.primary} onClick={action.onClick}>{action.label}</button>
            ) : (
              <button type="button" className={state === "connected" ? cardStyles.secondary : cardStyles.primary} aria-expanded={shown} aria-controls={bodyId} onClick={toggle} disabled={keepOpen}>{label}</button>
            )}
          </div>
          {syncedAt ? <small className={styles.sync}>Last sync {formatStamp(syncedAt)}</small> : null}
        </div>
      }
    >
      {message && !shown ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
      <div id={bodyId} className={styles.body} hidden={!shown}>{lazy && !shown ? null : children}</div>
    </Panel>
  );
}
