/**
 * FINAL v1 reward engine — pure logic (no RN imports).
 * One Standard package for everyone; no settings knobs.
 */

export type RewardOutcome =
  | 'independent_correct'
  | 'prompted_or_after_error_correct'
  | 'incorrect';

export type CelebrationVariant =
  | 'star_burst'
  | 'dot_clap'
  | 'high_five'
  | 'confetti_lite'
  | 'check_sparkle'
  | 'firework_arcs';

export type StreakMilestone = null | 3 | 5 | 10 | 'plus5';

export const CELEBRATION_POOL: readonly CelebrationVariant[] = [
  'star_burst',
  'dot_clap',
  'high_five',
  'confetti_lite',
  'check_sparkle',
  'firework_arcs',
] as const;

export const TOKEN_CAPACITY = 10;

export const VOCAL_LINES = ['Nice!', 'Great match!', 'You got it!', 'Yes!'] as const;

/** Hard caps from FINAL v1 SPEC (ms). */
export const TIMING = {
  independentMin: 900,
  independentTypical: 1200,
  independentCap: 1800,
  promptedMin: 450,
  promptedTypical: 600,
  promptedCap: 700,
  incorrectMin: 400,
  incorrectTypical: 500,
  incorrectCap: 600,
  exchangeMin: 1800,
  exchangeCap: 2200,
  streak10ExtraCap: 900,
  plus5ExtraCap: 1200,
} as const;

export function classifyOutcome(opts: {
  isCorrect: boolean;
  /** Wrong presses already on this stimulus *before* this answer. */
  wrongsOnCurrentCard: number;
}): RewardOutcome {
  if (!opts.isCorrect) return 'incorrect';
  if (opts.wrongsOnCurrentCard > 0) return 'prompted_or_after_error_correct';
  return 'independent_correct';
}

/**
 * Pick uniformly among variants that are not in the last two plays.
 * Returns the next lastTwo history (newest at end).
 */
export function pickCelebrationVariant(
  lastTwo: readonly CelebrationVariant[],
  random: () => number = Math.random
): { variant: CelebrationVariant; nextLastTwo: CelebrationVariant[] } {
  const blocked = new Set(lastTwo.slice(-2));
  let candidates = CELEBRATION_POOL.filter((v) => !blocked.has(v));
  if (candidates.length === 0) candidates = [...CELEBRATION_POOL];
  const idx = Math.floor(random() * candidates.length) % candidates.length;
  const variant = candidates[idx];
  const nextLastTwo = [...lastTwo.slice(-1), variant];
  return { variant, nextLastTwo };
}

export function resolveStreakMilestone(streak: number): StreakMilestone {
  if (streak === 3) return 3;
  if (streak === 5) return 5;
  if (streak === 10) return 10;
  if (streak > 10 && streak % 5 === 0) return 'plus5';
  return null;
}

/** +1 token on independent correct; exchange when hitting capacity. */
export function applyTokenGain(
  tokens: number,
  capacity: number = TOKEN_CAPACITY
): { tokens: number; exchanged: boolean; gained: boolean } {
  const next = tokens + 1;
  if (next >= capacity) {
    return { tokens: 0, exchanged: true, gained: true };
  }
  return { tokens: next, exchanged: false, gained: true };
}

export function shouldPlayVocal(random: () => number = Math.random): boolean {
  return random() < 0.3;
}

export function pickVocalLine(
  random: () => number = Math.random
): (typeof VOCAL_LINES)[number] {
  const i = Math.floor(random() * VOCAL_LINES.length) % VOCAL_LINES.length;
  return VOCAL_LINES[i];
}

export interface RewardPlan {
  outcome: RewardOutcome;
  durationMs: number;
  variant: CelebrationVariant | null;
  milestone: StreakMilestone;
  /** Semitone pitch lift for SFX (0–5). */
  pitchSemitones: number;
  addToken: boolean;
  tokenExchange: boolean;
  tokensAfter: number;
  vocal: (typeof VOCAL_LINES)[number] | null;
  haptic:
    | 'none'
    | 'light_single'
    | 'light_double'
    | 'soft_triple'
    | 'medium_triple';
  showParticles: boolean;
  particleCount: number;
  dotAction: 'peek' | 'nod' | 'clap' | 'hop' | 'spin' | 'dance' | 'hidden';
  nextLastTwo: CelebrationVariant[];
}

export interface PlanInput {
  outcome: RewardOutcome;
  /** Streak *after* this answer (0 for prompted/incorrect). */
  streakAfter: number;
  tokensBefore: number;
  lastTwo: readonly CelebrationVariant[];
  random?: () => number;
}

/**
 * Build the full reinforcer plan for one trial consequence.
 * Does not mutate metrics — tokens/streak are inputs from the caller.
 */
export function planReward(input: PlanInput): RewardPlan {
  const random = input.random ?? Math.random;

  if (input.outcome === 'incorrect') {
    return {
      outcome: 'incorrect',
      durationMs: TIMING.incorrectTypical,
      variant: null,
      milestone: null,
      pitchSemitones: 0,
      addToken: false,
      tokenExchange: false,
      tokensAfter: input.tokensBefore,
      vocal: null,
      haptic: 'none',
      showParticles: false,
      particleCount: 0,
      dotAction: 'hidden',
      nextLastTwo: [...input.lastTwo],
    };
  }

  if (input.outcome === 'prompted_or_after_error_correct') {
    return {
      outcome: 'prompted_or_after_error_correct',
      durationMs: TIMING.promptedTypical,
      variant: null,
      milestone: null,
      pitchSemitones: 0,
      addToken: false,
      tokenExchange: false,
      tokensAfter: input.tokensBefore,
      vocal: null,
      haptic: 'light_single',
      showParticles: false,
      particleCount: 0,
      dotAction: 'nod',
      nextLastTwo: [...input.lastTwo],
    };
  }

  // independent_correct
  const { variant, nextLastTwo } = pickCelebrationVariant(input.lastTwo, random);
  const milestone = resolveStreakMilestone(input.streakAfter);
  const tokenResult = applyTokenGain(input.tokensBefore);
  const pitchSemitones = Math.min(5, Math.max(0, input.streakAfter - 1));

  let durationMs: number = TIMING.independentTypical;
  let haptic: RewardPlan['haptic'] = 'light_double';
  let particleCount = 8;
  let dotAction: RewardPlan['dotAction'] = 'clap';

  if (milestone === 3) {
    durationMs = 1300;
    particleCount = 10;
    dotAction = 'hop';
  } else if (milestone === 5 || milestone === 'plus5') {
    durationMs = milestone === 'plus5' ? 1400 : 1400;
    haptic = 'soft_triple';
    particleCount = 12;
    dotAction = 'hop';
  } else if (milestone === 10) {
    durationMs = 1600;
    haptic = 'soft_triple';
    particleCount = 12;
    dotAction = 'spin';
  }

  if (tokenResult.exchanged) {
    durationMs = Math.max(durationMs, TIMING.exchangeMin);
    durationMs = Math.min(durationMs, TIMING.exchangeCap);
    haptic = 'medium_triple';
    particleCount = 12;
    dotAction = 'dance';
  }

  durationMs = Math.min(durationMs, tokenResult.exchanged ? TIMING.exchangeCap : TIMING.independentCap);

  const vocal =
    shouldPlayVocal(random) && !tokenResult.exchanged ? pickVocalLine(random) : null;

  return {
    outcome: 'independent_correct',
    durationMs,
    variant,
    milestone,
    pitchSemitones,
    addToken: true,
    tokenExchange: tokenResult.exchanged,
    tokensAfter: tokenResult.tokens,
    vocal,
    haptic,
    showParticles: true,
    particleCount,
    dotAction,
    nextLastTwo,
  };
}
