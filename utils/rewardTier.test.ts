import { describe, expect, it } from 'vitest';
import { resolveRewardTier, STREAK_MILESTONES, TIER_VISUALS } from './rewardTier';

describe('resolveRewardTier', () => {
  it('uses match for ordinary corrects', () => {
    expect(resolveRewardTier({ streak: 1 })).toBe('match');
    expect(resolveRewardTier({ streak: 2 })).toBe('match');
    expect(resolveRewardTier({ streak: 4 })).toBe('match');
    expect(resolveRewardTier({ streak: 6 })).toBe('match');
    expect(resolveRewardTier({ streak: 9 })).toBe('match');
  });

  it('correct after a miss (streak 0) is only the small cheer', () => {
    expect(resolveRewardTier({ streak: 0 })).toBe('match');
  });

  it('streak 3 reset: after miss, milestone cheer only returns on a fresh first-try streak', () => {
    // After miss + correct_after_error, UI streak is 0 → small cheer only.
    expect(resolveRewardTier({ streak: 0 })).toBe('match');
    // Building back: first-try 1, 2 stay match; first-try 3 escalates again.
    expect(resolveRewardTier({ streak: 1 })).toBe('match');
    expect(resolveRewardTier({ streak: 2 })).toBe('match');
    expect(resolveRewardTier({ streak: 3 })).toBe('streak3');
  });

  it('escalates on streak milestones', () => {
    expect(resolveRewardTier({ streak: 3 })).toBe('streak3');
    expect(resolveRewardTier({ streak: 5 })).toBe('streak5');
    expect(resolveRewardTier({ streak: 10 })).toBe('streak10');
  });

  it('reuses streak10 on later multiples of 5', () => {
    expect(resolveRewardTier({ streak: 15 })).toBe('streak10');
    expect(resolveRewardTier({ streak: 20 })).toBe('streak10');
  });

  it('finale overrides streak', () => {
    expect(resolveRewardTier({ streak: 1, isFinale: true })).toBe('finale');
    expect(resolveRewardTier({ streak: 10, isFinale: true })).toBe('finale');
  });

  it('exposes milestone list matching the plan', () => {
    expect([...STREAK_MILESTONES]).toEqual([3, 5, 10]);
  });

  it('keeps particle counts light for mid phones', () => {
    for (const tier of Object.keys(TIER_VISUALS) as Array<keyof typeof TIER_VISUALS>) {
      expect(TIER_VISUALS[tier].particleCount).toBeLessThanOrEqual(64);
      expect(TIER_VISUALS[tier].durationMs).toBeGreaterThan(500);
    }
  });
});
