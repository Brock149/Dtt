/**
 * Single mapping for reward visuals. Replace Lottie files under ./lottie/
 * and update the requires below — game code imports tiers from utils/rewards.
 */

/**
 * Streak edge-fire placeholder (Noto emoji flames). One knob for later tuning —
 * research may retire or redesign this; do not scatter toggles elsewhere.
 * - off: never show
 * - subtle: thinner / fewer flames
 * - full: current dense band (default)
 */
export type EdgeFireMode = 'off' | 'subtle' | 'full';

export const rewardConfig = {
  /** Default off per FT-7 research — keep path for A/B. */
  edgeFire: 'off' as EdgeFireMode,
};

export type RewardTier = 'match' | 'streak3' | 'streak5' | 'streak10' | 'finale';

export type LottieKey = 'match' | 'streak' | 'finale';

/** Bundled Lottie JSON — swap files + update requires to change art. */
export const REWARD_LOTTIE: Record<LottieKey, ReturnType<typeof require>> = {
  // Abstract sparkle / confetti only — no scene Lotties
  match: require('./lottie/match-sparkle.json'),
  streak: require('./lottie/match-sparkle.json'),
  finale: require('./lottie/finale-confetti.json'),
};

export type HapticLevel = 'light' | 'medium' | 'heavy' | 'success';

export interface TierVisualConfig {
  lottie: LottieKey;
  /** Keep low for mid-range tablets (~24–64). */
  particleCount: number;
  durationMs: number;
  haptic: HapticLevel;
  badgeText: string;
  badgeEmoji: string;
  /** Lottie scale relative to the shorter screen edge. */
  lottieScale: number;
}

export const TIER_VISUALS: Record<RewardTier, TierVisualConfig> = {
  match: {
    lottie: 'match',
    particleCount: 28,
    durationMs: 1260,
    haptic: 'success',
    badgeText: 'Great job!',
    badgeEmoji: '🌟',
    lottieScale: 0.42,
  },
  streak3: {
    lottie: 'streak',
    particleCount: 40,
    durationMs: 1540,
    haptic: 'medium',
    badgeText: '3 in a row!',
    badgeEmoji: '🔥',
    lottieScale: 0.5,
  },
  streak5: {
    lottie: 'streak',
    particleCount: 48,
    durationMs: 1820,
    haptic: 'heavy',
    badgeText: 'On fire!',
    badgeEmoji: '🔥',
    lottieScale: 0.58,
  },
  streak10: {
    lottie: 'finale',
    particleCount: 56,
    durationMs: 2240,
    haptic: 'heavy',
    badgeText: 'Amazing!',
    badgeEmoji: '🎉',
    lottieScale: 0.72,
  },
  finale: {
    lottie: 'finale',
    particleCount: 64,
    durationMs: 3080,
    haptic: 'heavy',
    badgeText: 'Round complete!',
    badgeEmoji: '🏆',
    lottieScale: 0.8,
  },
};

/** Streak lengths that upgrade the celebration (exact hits). */
export const STREAK_MILESTONES = [3, 5, 10] as const;
