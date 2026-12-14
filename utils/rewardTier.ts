import {
  STREAK_MILESTONES,
  TIER_VISUALS,
  type RewardTier,
} from '../assets/rewards/config';

export type { RewardTier };
export { TIER_VISUALS, STREAK_MILESTONES };

/**
 * Pick celebration tier from current streak / round end.
 * Milestones (3, 5, 10) escalate; other corrects stay on the small "match" tier.
 * Streaks above 10 that are multiples of 5 reuse the streak10 pack.
 */
export function resolveRewardTier(opts: {
  streak: number;
  isFinale?: boolean;
}): RewardTier {
  if (opts.isFinale) return 'finale';
  const streak = opts.streak;
  if (streak >= 10 && streak % 5 === 0) return 'streak10';
  if (streak === 5) return 'streak5';
  if (streak === 3) return 'streak3';
  return 'match';
}
