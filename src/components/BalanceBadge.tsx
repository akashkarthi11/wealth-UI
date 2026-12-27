import type { BalanceStatus } from "@/lib/types";

import Chip, { type ChipTone } from "./Chip";

const LABELS: Record<string, string> = {
  verified: "Verified",
  reported: "Reported",
  estimated: "Estimate",
  stale: "Stale",
  unknown: "Not recorded",
  pending_reconciliation: "Waiting",
};
const TONES: Record<string, ChipTone> = { verified: "pos", reported: "line", estimated: "warn", stale: "warn", pending_reconciliation: "warn" };

// The status of a money value, so an estimate is never read as a verified figure.
export default function BalanceBadge({ status }: { status: BalanceStatus | null | undefined }) {
  const key = status ?? "unknown";
  return <Chip tone={TONES[key]}>{LABELS[key] ?? key}</Chip>;
}
