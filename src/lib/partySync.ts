import type { MoviePartyState } from "./types";

const HARD_SEEK_SEC = 2;
const SOFT_DRIFT_SEC = 0.3;

// Where the movie should be right now, from the last state and the time since it arrived.
export function expectedPosition(state: MoviePartyState, receivedAt: number, now: number): number {
  return state.positionSec + (state.playing ? Math.max(0, now - receivedAt) / 1000 : 0);
}

// What a guest's player must do to follow the host: nothing, nudge its speed, or jump.
export function correction(playing: boolean, current: number, expected: number): { seekTo: number | null; rate: number } {
  const diff = current - expected;
  if (!playing) return { seekTo: Math.abs(diff) > SOFT_DRIFT_SEC ? expected : null, rate: 1 };
  if (Math.abs(diff) > HARD_SEEK_SEC) return { seekTo: expected, rate: 1 };
  if (Math.abs(diff) > SOFT_DRIFT_SEC) return { seekTo: null, rate: diff > 0 ? 0.95 : 1.05 };
  return { seekTo: null, rate: 1 };
}
