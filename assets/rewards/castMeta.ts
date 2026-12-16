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

/** Looping sprite actions (20 discrete 512px frames, seamless 20→1). */
export type SpriteActionId =
  | 'cheer-jump'
  | 'dance'
  | 'clap'
  | 'spin-wave'
  | 'bounce-wiggle';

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

/** @deprecated still-pose cycle — celebrations use SPRITE_ACTIONS now. */
export const POSE_CYCLE: readonly PoseId[] = ['cheer', 'jump', 'dance', 'wow'] as const;

export const SPRITE_ACTIONS: readonly SpriteActionId[] = [
  'cheer-jump',
  'dance',
  'clap',
  'spin-wave',
  'bounce-wiggle',
] as const;

/** Native size of each discrete in-app frame (512 source, no soft downscale). */
export const SPRITE_TILE = 512;
export const SPRITE_FRAME_COUNT = 20;
/** ~12 fps — seamless loop. */
export const SPRITE_FPS = 12;

export const WORD_POOL = [
  'AWESOME!',
  'WOW!',
  'YES!',
  'SUPER!',
  'NICE ONE!',
  'BOOM!',
  'LET’S GO!',
] as const;

/** Pick a sprite action, optionally avoiding one just used. */
export function pickSpriteAction(
  avoid?: SpriteActionId | null,
  random: () => number = Math.random
): SpriteActionId {
  const pool = avoid
    ? SPRITE_ACTIONS.filter((a) => a !== avoid)
    : SPRITE_ACTIONS;
  return pool[Math.floor(random() * pool.length)] ?? SPRITE_ACTIONS[0];
}
