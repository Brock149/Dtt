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

/** Looping sprite actions (512px frames, last frame flows back into the first). */
export type SpriteActionId =
  | 'cheer-jump'
  | 'dance'
  | 'clap'
  | 'spin-wave'
  | 'bounce-wiggle';

export type FxId = 'confetti_cannon' | 'starburst' | 'finale_confetti';

/** Good-try / finale still uses Zoom as the default face. */
export const LEAD_CHARACTER: CharacterId = 'zoom';

export const CHEERLEADER_POOL: readonly CharacterId[] = [
  'pop',
  'gigi',
  'boba',
  'wiggle',
] as const;

/** @deprecated alias — cheerleader rotation pool */
export const CHARACTER_POOL = CHEERLEADER_POOL;

/** Finished jump-joy cast — reward picker draws 2 at a time from this set. */
export const SQUAD: readonly CharacterId[] = [
  'zoom',
  'pop',
  'gigi',
  'boba',
  'wiggle',
] as const;

/** @deprecated still-pose cycle — celebrations use SPRITE_ACTIONS now. */
export const POSE_CYCLE: readonly PoseId[] = ['cheer', 'jump', 'dance', 'wow'] as const;

/**
 * Live reward actions. Only jump-joy (cheer-jump) for now —
 * other dances stay on disk until redone like the jump recipe.
 */
export const SPRITE_ACTIONS: readonly SpriteActionId[] = ['cheer-jump'] as const;

/** Parked until redo — not used by the reward picker. */
export const PARKED_SPRITE_ACTIONS: readonly SpriteActionId[] = [
  'dance',
  'clap',
  'spin-wave',
  'bounce-wiggle',
] as const;

/** Native tile size on in-app sheets (512 source, no soft downscale). */
export const SPRITE_TILE = 512;
/** Length of the original AI banks. Playback uses each bank's own frame list length. */
export const SPRITE_FRAME_COUNT = 20;
/** Jump-joy playback fps. Faster loops; celebration overlay timers stay the same. */
export const SPRITE_FPS = 18;
/**
 * On-screen zoom for jump-joy pals. About 10% smaller than the previous 1.8125 zoom.
 * The actor box grows with the sprite so Android does not clip feet or shadows.
 */
export const JUMP_JOY_DRAW_SCALE = 1.63125;
/**
 * Jump frames share a 512 canvas, but each Pal's body fills a different
 * amount of that canvas. These multipliers bring every standing body up to
 * Zoom's size. The shared draw scale can change; these ratios stay so every
 * Pal keeps the same body size as the others.
 */
export const JUMP_JOY_BODY_SCALE: Record<CharacterId, number> = {
  zoom: 1,
  pop: 1.237,
  gigi: 1.376,
  boba: 1.31,
  wiggle: 1.131,
};
export const JUMP_JOY_BODY_SCALE_MAX = 1.376;

export function jumpJoyBodyScale(character: CharacterId): number {
  return JUMP_JOY_BODY_SCALE[character] ?? 1;
}

/** Banks whose frames already include a ground shadow (actor skips its own). */
const BAKED_SHADOW_BANKS: ReadonlySet<string> = new Set([
  'zoom/cheer-jump',
  'pop/cheer-jump',
  'gigi/cheer-jump',
  'boba/cheer-jump',
  'wiggle/cheer-jump',
]);

export function hasBakedShadow(character: CharacterId, action: SpriteActionId): boolean {
  return BAKED_SHADOW_BANKS.has(`${character}/${action}`);
}

export const WORD_POOL = [
  'AWESOME!',
  'WOW!',
  'YES!',
  'SUPER!',
  'NICE ONE!',
  'BOOM!',
  'LET’S GO!',
] as const;

/** Pick a live sprite action (jump-joy only for now). */
export function pickSpriteAction(
  avoid?: SpriteActionId | null,
  random: () => number = Math.random
): SpriteActionId {
  const pool = avoid
    ? SPRITE_ACTIONS.filter((a) => a !== avoid)
    : [...SPRITE_ACTIONS];
  // With a single live action, avoid may empty the pool — fall back to jump-joy.
  if (pool.length === 0) return SPRITE_ACTIONS[0];
  return pool[Math.floor(random() * pool.length)] ?? SPRITE_ACTIONS[0];
}

/**
 * Pick 2 distinct Pals from the finished jump-joy set.
 * Avoids immediate repeats of either of the last two shown.
 */
export function pickJumpDuo(
  lastTwo: readonly CharacterId[],
  random: () => number = Math.random
): { lead: CharacterId; variant: CharacterId; nextLastTwo: CharacterId[] } {
  const blocked = new Set(lastTwo.slice(-2));
  let candidates = SQUAD.filter((id) => !blocked.has(id));
  if (candidates.length < 2) candidates = [...SQUAD];

  const firstIdx = Math.floor(random() * candidates.length) % candidates.length;
  const lead = candidates[firstIdx];
  const rest = candidates.filter((id) => id !== lead);
  const secondPool = rest.length > 0 ? rest : SQUAD.filter((id) => id !== lead);
  const secondIdx = Math.floor(random() * secondPool.length) % secondPool.length;
  const variant = secondPool[secondIdx];

  return { lead, variant, nextLastTwo: [lead, variant] };
}
