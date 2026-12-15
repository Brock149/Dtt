/** −6 dB ≈ 0.5 linear gain (prompted / after-error path). */
export const PROMPTED_VOLUME = 0.5;
export const INDEPENDENT_VOLUME = 1.0;

/** Semitone → playback rate (equal temperament). Cap 0–5. */
export function semitoneRate(semitones: number): number {
  const s = Math.max(0, Math.min(5, semitones));
  return Math.pow(2, s / 12);
}
