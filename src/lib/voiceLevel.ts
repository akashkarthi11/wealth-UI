// Speech detection and the movie volume while someone talks.

export const SPEAK_LEVEL = 0.02;
export const HOLD_MS = 700;
export const DUCK_TO = 0.2;

// Loudness 0..1 of one block of browser audio samples (bytes centred on 128).
export function level(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = (samples[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

// The time until which a voice counts as speaking: it stays on for a short hold after the last loud block, so a pause between words does not flutter the movie volume.
export function speechUntil(previous: number, loudness: number, now: number): number {
  return loudness >= SPEAK_LEVEL ? now + HOLD_MS : previous;
}

// The volume the movie plays at: the viewer's own setting, lowered while anyone speaks.
export function movieVolume(base: number, speaking: boolean): number {
  const clean = Math.min(1, Math.max(0, base));
  return speaking ? clean * DUCK_TO : clean;
}
