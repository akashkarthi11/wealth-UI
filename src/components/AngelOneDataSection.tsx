"use client";

import Link from "next/link";
import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { BrokerUserStatus } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import { RefreshIcon } from "./icons";
import Panel from "./Panel";
import PriceHistoryFetch from "./PriceHistoryFetch";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./GmailDataSection.module.css";

// Fetches the user's own Angel One holdings and cash on request, with the login saved in Connections > Mine. The holdings go to their own demat account on Investments.
// For an admin it also holds the price history fetch: the daily closes of every stock anyone holds, common to all users (the technical figures in Stock evidence need them).
export default function AngelOneDataSection({ isAdmin = false }: { isAdmin?: boolean }) {
  const { data, loading, error, reload } = useApi<BrokerUserStatus>(ENDPOINTS.broker.status);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function fetchNow() {
    setBusy(true);
    setMessage(null);
    const result = await apiPost<BrokerUserStatus>(ENDPOINTS.broker.fetch);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: `Fetched: ${result.data?.fetchNote ?? "done"}.` } : { ok: false, text: result.error });
    reload();
  }

  let body;
  if (loading && !data) {
    body = <StateMessage kind="loading" text="Checking Angel One…" />;
  } else if (error || !data) {
    body = <StateMessage kind="error" text={error || "Angel One could not be loaded."} onRetry={reload} />;
  } else if (!data.providerOn) {
    body = <p className={styles.note}>An admin has not switched Angel One on yet. Ask them to turn it on in Connections.</p>;
  } else if (!data.saved) {
    body = (
      <p className={styles.note}>
        Save your Angel One login in <Link href="/my-connections" className={styles.link}>Connections</Link> first.
      </p>
    );
  } else {
    body = (
      <>
        <div className={cardStyles.actions}>
          <span className={cardStyles.hintText}>
            {data.fetchAt ? `Last fetch ${formatStamp(data.fetchAt)}: ${data.fetchNote ?? ""}.` : "No fetch yet."} {data.autoFetch ? (data.jobOn ? `Automatic fetch is on (market hours, every ${data.intervalMinutes === 60 ? "hour" : `${data.intervalMinutes} min`}).` : "Automatic fetch is on for you, but an admin has switched it off.") : "Automatic fetch starts once the login is saved in Connections."}
          </span>
          <span className={cardStyles.buttons}>
            <button type="button" className={cardStyles.secondary} onClick={fetchNow} disabled={busy}><RefreshIcon /> {busy ? "Fetching…" : "Fetch now"}</button>
          </span>
        </div>
        {message ? <p className={message.ok ? cardStyles.ok : cardStyles.error} role="status">{message.text}</p> : null}
      </>
    );
  }

  return (
    <Stack>
      <Panel title="From Angel One" hint="Reads your holdings and cash when you ask. They go to your own Angel One demat account; the cash is a reported balance only and is not added to net worth.">
        <div className={styles.sections}>{body}</div>
      </Panel>
      {isAdmin ? (
        <Panel title="Price history" hint="The daily closes of every stock anyone holds, common to all users and stored once per stock. Fetched with your own Angel One login; only the days that are missing are asked for.">
          <PriceHistoryFetch />
        </Panel>
      ) : null}
    </Stack>
  );
}
