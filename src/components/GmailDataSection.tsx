"use client";

import Link from "next/link";

import { ENDPOINTS } from "@/lib/constants";
import type { GmailStatus } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import GmailSync from "./GmailSync";
import styles from "./GmailDataSection.module.css";
import Panel from "./Panel";
import StateMessage from "./StateMessage";

const HINT = "Reads your Gmail when you ask. Alerts and statement rows are saved to Transactions; the figures are for reference only.";

// What is read from the user's Gmail, on the Data quality screen: the bank alerts and the statements, with what each read found. Connecting Gmail and saving the credentials stay on
// My connections; this section only reads. Everything it saves goes to Transactions (a doubtful line waits above), and the figures it shows are for reference only.
export default function GmailDataSection() {
  const { data, loading, error, reload } = useApi<GmailStatus>(ENDPOINTS.gmail.status);

  let body;
  let ready = false;
  if (loading && !data) {
    body = <StateMessage kind="loading" text="Checking Gmail…" />;
  } else if (error || !data) {
    body = <StateMessage kind="error" text={error || "Gmail could not be loaded."} onRetry={reload} />;
  } else if (!data.connected) {
    body = (
      <p className={styles.note}>
        Connect Gmail in <Link href="/my-connections" className={styles.link}>My connections</Link> to read bank alerts and statements.
      </p>
    );
  } else if (data.status === "failed") {
    body = (
      <p className={styles.note}>
        Gmail needs to be reconnected. Open <Link href="/my-connections" className={styles.link}>My connections</Link> to reconnect it.
      </p>
    );
  } else {
    ready = true;
    body = <GmailSync status={data} onChanged={reload} />;
  }

  // Connected: the sync screen with the hint above. Any other state keeps the single panel.
  if (ready) {
    return (
      <div>
        <p className={styles.lead}>{HINT}</p>
        {body}
      </div>
    );
  }

  return (
    <Panel title="From Gmail" hint={HINT}>
      <div className={styles.sections}>{body}</div>
    </Panel>
  );
}
