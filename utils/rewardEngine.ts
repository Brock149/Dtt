/**
 * Party Arcade reward engine — Pal Squad cast (pure logic, no RN imports).
 */

import {
  CHEERLEADER_POOL,
  LEAD_CHARACTER,
  WORD_POOL,
  type CharacterId,
} from '../assets/rewards/castMeta';

export type RewardOutcome =
  | 'independent_correct'
  | 'prompted_or_after_error_correct'
  | 'incorrect';

/** @deprecated kept for old tests — cheerleader CharacterId */
export type CelebrationVariant = CharacterId;

export type StreakMilestone = null | 3 | 5 | 10 | 'plus5';

export const CELEBRATION_POOL = CHEERLEADER_POOL;
export const CHARACTER_POOL = CHEERLEADER_POOL;

export const PARTY_METER_CAPACITY = 10;
/** @deprecated alias — prefer PARTY_METER_CAPACITY */
export const TOKEN_CAPACITY = PARTY_METER_CAPACITY;

export const VOCAL_LINES = WORD_POOL;

export const TIMING = {
  independentMin: 1000,
  independentTypical: 1400,
  independentCap: 1600,
  promptedMin: 700,
  promptedTypical: 900,
  promptedCap: 1100,
  incorrectMin: 400,
  incorrectTypical: 500,
  incorrectCap: 600,
  exchangeMin: 2800,
  exchangeCap: 3200,
  streak10ExtraCap: 1600,
  plus5ExtraCap: 1500,
} as const;

export function classifyOutcome(opts: {
  isCorrect: boolean;
  wrongsOnCurrentCard: number;
}): RewardOutcome {
  if (!opts.isCorrect) return 'incorrect';
  if (opts.wrongsOnCurrentCard > 0) return 'prompted_or_after_error_correct';
  return 'independent_correct';
}

/** Rotate cheerleaders (not Zoom) — no immediate last-two repeats. */
export function pickCelebrationVariant(
  lastTwo: readonly CharacterId[],
  random: () => number = Math.random
): { variant: CharacterId; nextLastTwo: CharacterId[] } {
  const blocked = new Set(lastTwo.slice(-2));
  let candidates = CHEERLEADER_POOL.filter((v) => !blocked.has(v));
  if (candidates.length === 0) candidates = [...CHEERLEADER_POOL];
  const idx = Math.floor(random() * candidates.length) % candidates.length;
  const variant = candidates[idx];
  const nextLastTwo = [...lastTwo.slice(-1), variant];
  return { variant, nextLastTwo };
}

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
  /** Cheerleader id (or null). Lead is always Zoom when showLead. */
  variant: CharacterId | null;
  /** Always Zoom for corrects. */
  lead: CharacterId | null;
  /** Meter-full: entire Pal Squad on screen. */
  showSquad: boolean;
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
  random?: () => number;
}

export function planReward(input: PlanInput): RewardPlan {
  const random = input.random ?? Math.random;

  if (input.outcome === 'incorrect') {
    return {
      outcome: 'incorrect',
      durationMs: TIMING.incorrectTypical,
      variant: null,
      lead: null,
      showSquad: false,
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

  const { variant, nextLastTwo } = pickCelebrationVariant(input.lastTwo, random);
  const milestone = resolveStreakMilestone(input.streakAfter);
  const tokenResult = applyTokenGain(input.tokensBefore);
  const pitchSemitones = Math.min(5, Math.max(0, input.streakAfter - 1));

  let durationMs: number = TIMING.independentTypical;
  let haptic: RewardPlan['haptic'] = 'light_double';
  let particleCount = 48;
  let characterScale = 0.38;
  let showFireworks = false;
  let edgeFireLevel: RewardPlan['edgeFireLevel'] = 0;

  if (input.streakAfter >= 3) edgeFireLevel = 1;
  if (input.streakAfter >= 5) edgeFireLevel = 2;
  if (input.streakAfter >= 10) edgeFireLevel = 3;

  if (milestone === 3) {
    durationMs = 1500;
    particleCount = 56;
    characterScale = 0.4;
  } else if (milestone === 5 || milestone === 'plus5') {
    durationMs = 1550;
    haptic = 'soft_triple';
    particleCount = 64;
    characterScale = 0.42;
    showFireworks = true;
  } else if (milestone === 10) {
    durationMs = 1600;
    haptic = 'soft_triple';
    particleCount = 72;
    characterScale = 0.45;
    showFireworks = true;
  }

  if (tokenResult.exchanged) {
    durationMs = TIMING.exchangeCap;
    haptic = 'medium_triple';
    particleCount = 80;
    characterScale = 0.42;
    showFireworks = true;
  }

  durationMs = Math.min(
    durationMs,
    tokenResult.exchanged ? TIMING.exchangeCap : TIMING.independentCap
  );

  const wordPop = pickWord(random);

  return {
    outcome: 'independent_correct',
    durationMs,
    variant,
    lead: LEAD_CHARACTER,
    showSquad: tokenResult.exchanged,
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
