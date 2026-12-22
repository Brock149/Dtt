/**
 * Party Arcade reward engine — Pal Squad cast (pure logic, no RN imports).
 */

import {
  LEAD_CHARACTER,
  SQUAD,
  WORD_POOL,
  pickJumpDuo,
  type CharacterId,
} from '../assets/rewards/castMeta';

export type RewardOutcome =
  | 'independent_correct'
  | 'prompted_or_after_error_correct'
  | 'incorrect';

/** @deprecated kept for old tests — cheerleader CharacterId */
export type CelebrationVariant = CharacterId;

export type StreakMilestone = null | 3 | 5 | 10 | 'plus5';

/** Jump-joy reward cast (all finished Pals). */
export const CELEBRATION_POOL = SQUAD;
export const CHARACTER_POOL = SQUAD;

export const PARTY_METER_CAPACITY = 10;
/** @deprecated alias — prefer PARTY_METER_CAPACITY */
export const TOKEN_CAPACITY = PARTY_METER_CAPACITY;

export const VOCAL_LINES = WORD_POOL;

/** One clock for every correct-answer celebration. Measured short bursts were already readable. */
export const CORRECT_CELEBRATE_MS = 1400;

export const TIMING = {
  /** Same length for first-try, streak, and after-a-miss corrects. */
  independentMin: CORRECT_CELEBRATE_MS,
  independentTypical: CORRECT_CELEBRATE_MS,
  independentCap: CORRECT_CELEBRATE_MS,
  /** Center-only streak milestone burst (FT-7). */
  milestoneBurstMs: CORRECT_CELEBRATE_MS,
  promptedMin: CORRECT_CELEBRATE_MS,
  promptedTypical: CORRECT_CELEBRATE_MS,
  promptedCap: CORRECT_CELEBRATE_MS,
  incorrectMin: 560,
  incorrectTypical: 700,
  incorrectCap: 850,
  /** Safety cap while Party Present waits for taps + reveal. */
  exchangeMin: 4000,
  exchangeCap: 16000,
  /**
   * When meter fills: play this normal first-try celebrate first,
   * then Party Present as the exchange bonus (not a replacement).
   */
  presentMatchFirstMs: CORRECT_CELEBRATE_MS,
  /** Big single-Pal reveal hold + bounce into stamp slot. */
  presentCelebrateMs: 2800,
  /** Full Pal stamp row — readable “Squad complete!” after the slam. */
  albumCompleteCelebrateMs: 4000,
  streak10ExtraCap: 2200,
  plus5ExtraCap: 2100,
} as const;

export function classifyOutcome(opts: {
  isCorrect: boolean;
  wrongsOnCurrentCard: number;
}): RewardOutcome {
  if (!opts.isCorrect) return 'incorrect';
  if (opts.wrongsOnCurrentCard > 0) return 'prompted_or_after_error_correct';
  return 'independent_correct';
}

/**
 * @deprecated Prefer pickJumpDuo — rewards now pick 2 from the full jump set.
 * Kept for old tests / callers that only need one buddy id.
 */
export function pickCelebrationVariant(
  lastTwo: readonly CharacterId[],
  random: () => number = Math.random
): { variant: CharacterId; nextLastTwo: CharacterId[] } {
  const { variant, nextLastTwo } = pickJumpDuo(lastTwo, random);
  return { variant, nextLastTwo };
}

export { pickJumpDuo };

export function pickWord(random: () => number = Math.random): string {
  const i = Math.floor(random() * WORD_POOL.length) % WORD_POOL.length;
  return WORD_POOL[i];
}

export function resolveStreakMilestone(streak: number): StreakMilestone {
  if (streak === 3) return 3;
  if (streak === 5) return 5;
  if (streak === 10) return 10;
  if (streak > 10 && streak % 5 === 0) return 'plus5';
  return null;
}

export function applyTokenGain(
  tokens: number,
  capacity: number = PARTY_METER_CAPACITY
): { tokens: number; exchanged: boolean; gained: boolean } {
  const next = tokens + 1;
  if (next >= capacity) {
    return { tokens: 0, exchanged: true, gained: true };
  }
  return { tokens: next, exchanged: false, gained: true };
}

export function shouldPlayVocal(random: () => number = Math.random): boolean {
  return random() < 0.85;
}

export function pickVocalLine(random: () => number = Math.random): string {
  return pickWord(random);
}

export interface RewardPlan {
  outcome: RewardOutcome;
  durationMs: number;
  /** Second Pal from the jump-joy duo (or null). */
  variant: CharacterId | null;
  /** First Pal from the jump-joy duo (Zoom for good-try). */
  lead: CharacterId | null;
  /** Meter-full celebration after present opens: entire Pal Squad. */
  showSquad: boolean;
  /** Meter-full: show Party Present (2-tap always-a-prize). */
  showPresent: boolean;
  /** Brief center-only streak milestone (3/5/10) — no edge flames. */
  centerMilestoneBurst: boolean;
  /** Fraction of the shorter screen edge (~0.35–0.48). */
  characterScale: number;
  milestone: StreakMilestone;
  pitchSemitones: number;
  addToken: boolean;
  tokenExchange: boolean;
  tokensAfter: number;
  vocal: string | null;
  haptic:
    | 'none'
    | 'light_single'
    | 'light_double'
    | 'soft_triple'
    | 'medium_triple';
  showParticles: boolean;
  particleCount: number;
  showConfettiCannons: boolean;
  showStarburst: boolean;
  showFireworks: boolean;
  /** Computed for A/B; UI respects rewardConfig.edgeFire (default off). */
  edgeFire: boolean;
  edgeFireLevel: 0 | 1 | 2 | 3;
  wordPop: string | null;
  nextLastTwo: CharacterId[];
}

export interface PlanInput {
  outcome: RewardOutcome;
  streakAfter: number;
  tokensBefore: number;
  lastTwo: readonly CharacterId[];
  /** First-try corrects that fill the Party meter / open the gift. Default 10. */
  capacity?: number;
  random?: () => number;
}

/** Clamp Admin preset `corrects_to_gift` to a playable meter size. */
export function normalizeCorrectsToGift(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) return PARTY_METER_CAPACITY;
  return Math.min(50, Math.floor(n));
}

export function planReward(input: PlanInput): RewardPlan {
  const random = input.random ?? Math.random;
  const capacity = normalizeCorrectsToGift(input.capacity ?? PARTY_METER_CAPACITY);

  if (input.outcome === 'incorrect') {
    return {
      outcome: 'incorrect',
      durationMs: TIMING.incorrectTypical,
      variant: null,
      lead: null,
      showSquad: false,
      showPresent: false,
      centerMilestoneBurst: false,
      characterScale: 0,
      milestone: null,
      pitchSemitones: 0,
      addToken: false,
      tokenExchange: false,
      tokensAfter: input.tokensBefore,
      vocal: null,
      haptic: 'none',
      showParticles: false,
      particleCount: 0,
      showConfettiCannons: false,
      showStarburst: false,
      showFireworks: false,
      edgeFire: false,
      edgeFireLevel: 0,
      wordPop: null,
      nextLastTwo: [...input.lastTwo],
    };
  }

  if (input.outcome === 'prompted_or_after_error_correct') {
    return {
      outcome: 'prompted_or_after_error_correct',
      durationMs: TIMING.promptedTypical,
      variant: null,
      lead: LEAD_CHARACTER,
      showSquad: false,
      showPresent: false,
      centerMilestoneBurst: false,
      characterScale: 0.32,
      milestone: null,
      pitchSemitones: 0,
      addToken: false,
      tokenExchange: false,
      tokensAfter: input.tokensBefore,
      vocal: null,
      haptic: 'light_single',
      showParticles: true,
      particleCount: 10,
      showConfettiCannons: false,
      showStarburst: true,
      showFireworks: false,
      edgeFire: false,
      edgeFireLevel: 0,
      wordPop: 'Good try!',
      nextLastTwo: [...input.lastTwo],
    };
  }

  const { lead, variant, nextLastTwo } = pickJumpDuo(input.lastTwo, random);
  const milestone = resolveStreakMilestone(input.streakAfter);
  const tokenResult = applyTokenGain(input.tokensBefore, capacity);
  // Pitch climb disabled — every correct uses default pitch.
  const pitchSemitones = 0;
  // Meter-full still gets a normal first-try celebrate; Present is a bonus after.
  const centerMilestoneBurst = milestone != null && !tokenResult.exchanged;

  // Edge levels still computed for A/B if rewardConfig.edgeFire is re-enabled.
  let edgeFireLevel: RewardPlan['edgeFireLevel'] = 0;
  if (input.streakAfter >= 3) edgeFireLevel = 1;
  if (input.streakAfter >= 5) edgeFireLevel = 2;
  if (input.streakAfter >= 10) edgeFireLevel = 3;

  let durationMs: number = TIMING.independentTypical;
  let haptic: RewardPlan['haptic'] = 'light_double';
  let particleCount = 48;
  let characterScale = 0.38;
  let showFireworks = false;

  if (centerMilestoneBurst) {
    durationMs = TIMING.milestoneBurstMs;
    particleCount = milestone === 10 || milestone === 'plus5' ? 64 : 52;
    characterScale = milestone === 10 ? 0.44 : 0.4;
    haptic = milestone === 3 ? 'light_double' : 'soft_triple';
    showFireworks = milestone === 5 || milestone === 10 || milestone === 'plus5';
  }

  if (tokenResult.exchanged) {
    // Normal first-try juice first (Present bonus follows in the overlay).
    durationMs = TIMING.presentMatchFirstMs;
    haptic = 'medium_triple';
    particleCount = 64;
    characterScale = 0.4;
    showFireworks = false;
  }

  if (!tokenResult.exchanged && !centerMilestoneBurst) {
    durationMs = Math.min(durationMs, TIMING.independentCap);
  }

  const wordPop = pickWord(random);

  return {
    outcome: 'independent_correct',
    durationMs,
    variant,
    lead,
    showSquad: false,
    showPresent: tokenResult.exchanged,
    centerMilestoneBurst,
    characterScale,
    milestone,
    pitchSemitones,
    addToken: true,
    tokenExchange: tokenResult.exchanged,
    tokensAfter: tokenResult.tokens,
    vocal: wordPop,
    haptic,
    showParticles: true,
    particleCount,
    showConfettiCannons: true,
    showStarburst: true,
    showFireworks,
    edgeFire: edgeFireLevel > 0,
    edgeFireLevel,
    wordPop,
    nextLastTwo,
  };
}
