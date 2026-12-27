import type { OrderBlockBoardRow } from "@/lib/types";

import Chip, { type ChipTone } from "./Chip";

// The words and chips of an Order Block scan, shared by the board and by the holdings on Investments.
export const AI_WORD = { confirm: "AI confirms", caution: "AI cautions", reject: "AI rejects" } as const;
export const SIGNAL_WORD = { BUY_CANDIDATE: "Buy candidate", WATCH: "Watch", BUY_CONFIRMATION: "Buy confirmed", SELL_REVIEW: "Sell / exit review", BLOCK_BUY: "Buy blocked" } as const;
export const BIAS_WORD = { bullish: "Up", bearish: "Down", none: "None yet" } as const;
export const STATE_WORD = { fresh: "Fresh", mitigated: "Touched" } as const;

const AI_TONE: Record<keyof typeof AI_WORD, ChipTone> = { confirm: "pos", caution: "warn", reject: "neg" };
const SIGNAL_TONE: Record<keyof typeof SIGNAL_WORD, ChipTone> = { BUY_CANDIDATE: "pos", WATCH: "warn", BUY_CONFIRMATION: "pos", SELL_REVIEW: "neg", BLOCK_BUY: "neg" };
const SIGNAL_HELP = "Signal: bullish score above 65 is a buy candidate, 55 to 65 watch; a volume recovery confirms; a close under a recent bullish block is a sell review; a weak business blocks a buy";

// A price level without the currency sign, and a block as "low to high".
export const blockPrice = (value: number | null | undefined) =>
  value == null ? "—" : value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const blockRange = (low: number | null, high: number | null) => (low == null || high == null ? "—" : `${blockPrice(low)} to ${blockPrice(high)}`);

// The trading signal of a share; nothing when the scan gave none.
export function SignalChip({ row }: { row: OrderBlockBoardRow }) {
  if (!row.signal) return null;
  return <span title={SIGNAL_HELP}><Chip tone={SIGNAL_TONE[row.signal]}>{SIGNAL_WORD[row.signal]}</Chip></span>;
}

// The AI agent's verdict on the setup, with its reason as the tip; nothing until it has been checked.
export function AiChip({ row, confidence = false }: { row: OrderBlockBoardRow; confidence?: boolean }) {
  if (!row.aiVerdict) return null;
  return (
    <span title={row.aiRationale ?? ""}>
      <Chip tone={AI_TONE[row.aiVerdict]}>{AI_WORD[row.aiVerdict]}{confidence && row.aiConfidence != null ? ` ${row.aiConfidence}%` : ""}</Chip>
    </span>
  );
}
