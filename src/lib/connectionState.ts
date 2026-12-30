import type { BrokerUserStatus, GmailStatus, GrowwStatus, IndstocksStatus, SmsDevice, UpstoxStatus, ZerodhaStatus } from "./types";

// What a member sees for each connection: one state and, when known, when it last synced.
export type ConnState = "connected" | "attention" | "none";
export interface ConnSummary {
  state: ConnState;
  syncedAt?: string | null;
}

export const CONN_TEXT: Record<ConnState, string> = { connected: "Connected", attention: "Needs attention", none: "Not connected" };
export const CONN_ACTION: Record<ConnState, string> = { connected: "Manage", attention: "Manage", none: "Connect" };

export function gmailSummary(data: GmailStatus): ConnSummary {
  if (!data.connected) return { state: "none" };
  const failed = data.mailboxes?.length ? data.mailboxes.some((box) => box.status === "failed") : data.status === "failed";
  return { state: failed ? "attention" : "connected", syncedAt: data.checkedAt };
}

// Hours since the phone last reported, when longer than twice its catch-up interval (at least an hour); null while in touch or not reported yet.
export function phoneQuietHours(phone: SmsDevice): number | null {
  const last = phone.status?.reportedAt ?? phone.lastSeenAt;
  if (!last) return null;
  const minutes = Math.max(60, 2 * (phone.status?.syncMinutes ?? 0));
  const age = Date.now() - new Date(last).getTime();
  return age > minutes * 60 * 1000 ? Math.floor(age / 3600000) : null;
}

export function smsSummary(phones: SmsDevice[]): ConnSummary {
  if (phones.length === 0) return { state: "none" };
  const stale = phones.some((phone) => phoneQuietHours(phone) !== null || (phone.status != null && phone.status.autoSending !== "on"));
  const seen = phones.map((phone) => phone.lastSeenAt).filter(Boolean).sort().pop();
  return { state: stale ? "attention" : "connected", syncedAt: seen };
}

export function angelOneSummary(data: BrokerUserStatus): ConnSummary {
  const syncedAt = data.fetchAt ?? data.checkedAt;
  if (data.status === "failed") return { state: "attention", syncedAt };
  return { state: data.saved ? "connected" : "none", syncedAt };
}

// Zerodha and Upstox sign-ins end every morning, so a saved but signed-out account needs a new sign-in.
export function zerodhaSummary(data: ZerodhaStatus): ConnSummary {
  if (data.signedIn) return { state: "connected", syncedAt: data.fetchAt };
  return { state: data.apiKeySet && data.secretSet ? "attention" : "none", syncedAt: data.fetchAt };
}

export function upstoxSummary(data: UpstoxStatus): ConnSummary {
  if (data.signedIn || (data.autoSignIn && data.status !== "failed")) return { state: "connected", syncedAt: data.fetchAt };
  const saved = (data.apiKeySet && data.secretSet && !!data.redirectUri) || (data.apiKeySet && data.pinSet && data.totpSet);
  return { state: saved ? "attention" : "none", syncedAt: data.fetchAt };
}

export function indstocksSummary(data: IndstocksStatus): ConnSummary {
  if (data.status === "failed") return { state: "attention", syncedAt: data.fetchAt ?? data.checkedAt };
  return { state: data.tokenSet || data.autoSignIn ? "connected" : data.clientIdSet || data.mpinSet || data.totpSet ? "attention" : "none", syncedAt: data.fetchAt ?? data.checkedAt };
}

export function growwSummary(data: GrowwStatus): ConnSummary {
  if (data.status === "failed") return { state: "attention", syncedAt: data.fetchAt ?? data.checkedAt };
  return { state: data.tokenSet || data.autoSignIn ? "connected" : data.apiKeySet || data.totpSet ? "attention" : "none", syncedAt: data.fetchAt ?? data.checkedAt };
}
