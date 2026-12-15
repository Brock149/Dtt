/**
 * Pure Pal Squad cast metadata (no RN / asset requires — safe for Vitest).
 */

export type CharacterId = 'zoom' | 'pop' | 'gigi' | 'boba' | 'wiggle';

export type PoseId =
  | 'cheer'
  | 'jump'
  | 'dance'
  | 'wow'
  | 'celebration'
  | 'good_try';

export type FxId = 'confetti_cannon' | 'starburst' | 'finale_confetti';

/** Lead always Zoom; cheerleaders rotate without immediate last-2 repeats. */
export const LEAD_CHARACTER: CharacterId = 'zoom';

export const CHEERLEADER_POOL: readonly CharacterId[] = [
  'pop',
  'gigi',
  'boba',
  'wiggle',
] as const;

/** @deprecated alias — cheerleader rotation pool */
export const CHARACTER_POOL = CHEERLEADER_POOL;

export const SQUAD: readonly CharacterId[] = [
  'zoom',
  'pop',
  'gigi',
  'boba',
  'wiggle',
] as const;

/** Pose cycle during a celebration hold (~250ms swaps). */
export const POSE_CYCLE: readonly PoseId[] = ['cheer', 'jump', 'dance', 'wow'] as const;

export const WORD_POOL = [
  'AWESOME!',
  'WOW!',
  'YES!',
  'SUPER!',
  'NICE ONE!',
  'BOOM!',
  'LET’S GO!',
] as const;
