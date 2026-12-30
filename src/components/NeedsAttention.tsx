"use client";

import { angelOneSummary, gmailSummary, growwSummary, indstocksSummary, smsSummary, upstoxSummary, zerodhaSummary } from "@/lib/connectionState";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { BrokerUserStatus, GmailStatus, GrowwStatus, IndstocksStatus, SmsDevice, UpstoxStatus, WorkflowItem, ZerodhaStatus } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { plural } from "./fixes";
import styles from "./NeedsAttention.module.css";
import Panel from "./Panel";
import RowList, { type RowItem } from "./RowList";

const TOP = 3;

// Home, "Needs you": bank lines waiting for review (the first three, then one row for the rest) and connections that need a new sign-in.
// A read that fails is left out; when nothing is open the card says so.
export default function NeedsAttention() {
  const lines = useApi<WorkflowItem[]>(ENDPOINTS.transactions.workflowList);
  const gmail = useApi<GmailStatus>(ENDPOINTS.gmail.status);
  const phones = useApi<SmsDevice[]>(ENDPOINTS.sms.deviceList);
  const angel = useApi<BrokerUserStatus>(ENDPOINTS.broker.status);
  const zerodha = useApi<ZerodhaStatus>(ENDPOINTS.zerodha.status);
  const upstox = useApi<UpstoxStatus>(ENDPOINTS.upstox.status);
  const indstocks = useApi<IndstocksStatus>(ENDPOINTS.indstocks.status);
  const groww = useApi<GrowwStatus>(ENDPOINTS.groww.status);

  const waiting = lines.data ?? [];
  const broken = [
    gmail.data && gmailSummary(gmail.data).state === "attention" ? "Gmail" : "",
    phones.data && smsSummary(phones.data).state === "attention" ? "SMS phone" : "",
    angel.data && angelOneSummary(angel.data).state === "attention" ? "Angel One" : "",
    zerodha.data && zerodhaSummary(zerodha.data).state === "attention" ? "Zerodha" : "",
    upstox.data && upstoxSummary(upstox.data).state === "attention" ? "Upstox" : "",
    indstocks.data && indstocksSummary(indstocks.data).state === "attention" ? "INDstocks" : "",
    groww.data && growwSummary(groww.data).state === "attention" ? "Groww" : "",
  ].filter(Boolean);

  const rows: RowItem[] = waiting.slice(0, TOP).map((item) => ({
    key: item.id,
    href: ROUTES.dataQuality,
    title: item.description,
    sub: `To review · ${formatDay(item.occurredOn)}`,
    value: `${item.direction === "credit" ? "+" : "−"}${formatMoney(item.amount)}`,
  }));
  if (waiting.length > TOP) {
    rows.push({ key: "more", href: ROUTES.dataQuality, title: `${plural(waiting.length - TOP, "more transaction", "more transactions")} to review`, sub: "Open To review" });
  }
  if (broken.length > 0) {
    rows.push({ key: "connections", href: ROUTES.myConnections, title: broken.join(", "), sub: `${broken.length === 1 ? "Needs" : "Need"} a new sign-in · Open Connections` });
  }
  const open = waiting.length + broken.length;
  const checking = lines.loading && !lines.data;

  return (
    <Panel title="Needs you" aside={open > 0 ? <span className={styles.count}>{open} open</span> : undefined}>
      {rows.length > 0 ? <RowList rows={rows} label="Needs you" /> : <p className={styles.clear}>{checking ? "Checking…" : "Nothing needs you right now."}</p>}
    </Panel>
  );
}
