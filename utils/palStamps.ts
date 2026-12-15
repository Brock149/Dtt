/**
 * Pure Pal stamp row helpers (no RN).
 * Jetpack Joyride–style: 5 silhouettes fill one-by-one; full row → payoff → reset.
 */

import { SQUAD, type CharacterId } from '../assets/rewards/castMeta';

/** Fixed row of 5 Pal silhouettes (album = this row). */
export const ALL_PAL_STAMPS: readonly CharacterId[] = SQUAD;
export const STAMP_ROW_SIZE = ALL_PAL_STAMPS.length;

/** Prefer a Pal whose silhouette is still empty; then rotate avoiding last awarded. */
export function pickStampToAward(
  filled: readonly CharacterId[],
  lastAwarded: CharacterId | null,
  random: () => number = Math.random
): CharacterId {
  const have = new Set(filled);
  const unused = ALL_PAL_STAMPS.filter((id) => !have.has(id));
  const pool =
    unused.length > 0
      ? unused
      : ALL_PAL_STAMPS.filter((id) => id !== lastAwarded);
  const candidates = pool.length > 0 ? pool : [...ALL_PAL_STAMPS];
  const idx = Math.floor(random() * candidates.length) % candidates.length;
  return candidates[idx];
}

export function mergeStamp(
  filled: readonly CharacterId[],
  next: CharacterId
): CharacterId[] {
  if (filled.includes(next)) return [...filled];
  return [...filled, next];
}

export function isStampRowComplete(filled: readonly CharacterId[]): boolean {
  return ALL_PAL_STAMPS.every((id) => filled.includes(id));
}

/** After full-row payoff, clear the row for the next cycle. */
export function resetStampRow(): CharacterId[] {
  return [];
}

export function stampStorageKey(profileId: string | null | undefined): string {
  return `pal-stamps:${profileId || 'session'}`;
}
