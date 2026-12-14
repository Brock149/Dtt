import { describe, expect, it } from 'vitest';
import {
  applyTokenGain,
  CELEBRATION_POOL,
  classifyOutcome,
  pickCelebrationVariant,
  planReward,
  resolveStreakMilestone,
  TOKEN_CAPACITY,
} from './rewardEngine';

describe('classifyOutcome', () => {
  it('marks first-try correct as independent', () => {
    expect(classifyOutcome({ isCorrect: true, wrongsOnCurrentCard: 0 })).toBe(
      'independent_correct'
    );
  });

  it('marks correct after misses as prompted/after-error', () => {
    expect(classifyOutcome({ isCorrect: true, wrongsOnCurrentCard: 1 })).toBe(
      'prompted_or_after_error_correct'
    );
    expect(classifyOutcome({ isCorrect: true, wrongsOnCurrentCard: 2 })).toBe(
      'prompted_or_after_error_correct'
    );
  });

  it('marks wrong selections as incorrect', () => {
    expect(classifyOutcome({ isCorrect: false, wrongsOnCurrentCard: 0 })).toBe(
      'incorrect'
    );
  });
});

describe('pickCelebrationVariant', () => {
  it('never immediately repeats either of the last two', () => {
    let lastTwo: ReturnType<typeof pickCelebrationVariant>['nextLastTwo'] = [];
    const seenPairs: string[] = [];
    for (let i = 0; i < 40; i++) {
      const { variant, nextLastTwo } = pickCelebrationVariant(lastTwo, () => 0.42);
      if (lastTwo.includes(variant)) {
        throw new Error(`repeat of recent variant ${variant}`);
      }
      seenPairs.push(variant);
      lastTwo = nextLastTwo;
    }
    expect(seenPairs.length).toBe(40);
  });

  it('can eventually use every pool member', () => {
    const used = new Set<string>();
    let lastTwo: ReturnType<typeof pickCelebrationVariant>['nextLastTwo'] = [];
    let seed = 0;
    for (let i = 0; i < 200; i++) {
      const { variant, nextLastTwo } = pickCelebrationVariant(lastTwo, () => {
        seed = (seed * 17 + 3) % 1000;
        return seed / 1000;
      });
      used.add(variant);
      lastTwo = nextLastTwo;
    }
    expect(used.size).toBe(CELEBRATION_POOL.length);
  });
});

describe('resolveStreakMilestone', () => {
  it('fires at 3 / 5 / 10 and every +5 after', () => {
    expect(resolveStreakMilestone(1)).toBeNull();
    expect(resolveStreakMilestone(2)).toBeNull();
    expect(resolveStreakMilestone(3)).toBe(3);
    expect(resolveStreakMilestone(4)).toBeNull();
    expect(resolveStreakMilestone(5)).toBe(5);
    expect(resolveStreakMilestone(10)).toBe(10);
    expect(resolveStreakMilestone(15)).toBe('plus5');
    expect(resolveStreakMilestone(20)).toBe('plus5');
  });
});

describe('applyTokenGain', () => {
  it('adds tokens until exchange at capacity', () => {
    let tokens = 0;
    for (let i = 0; i < TOKEN_CAPACITY - 1; i++) {
      const r = applyTokenGain(tokens);
      expect(r.exchanged).toBe(false);
      expect(r.gained).toBe(true);
      tokens = r.tokens;
    }
    expect(tokens).toBe(TOKEN_CAPACITY - 1);
    const exchange = applyTokenGain(tokens);
    expect(exchange.exchanged).toBe(true);
    expect(exchange.tokens).toBe(0);
  });
});

describe('planReward differential feedback', () => {
  it('independent correct gets juice + token + streak-aware duration', () => {
    const plan = planReward({
      outcome: 'independent_correct',
      streakAfter: 1,
      tokensBefore: 0,
      lastTwo: [],
      random: () => 0.1,
    });
    expect(plan.addToken).toBe(true);
    expect(plan.variant).not.toBeNull();
    expect(plan.showParticles).toBe(true);
    expect(plan.haptic).toBe('light_double');
    expect(plan.durationMs).toBeGreaterThanOrEqual(900);
    expect(plan.durationMs).toBeLessThanOrEqual(1800);
  });

  it('prompted/after-error is lighter: no token, no particles, short window', () => {
    const plan = planReward({
      outcome: 'prompted_or_after_error_correct',
      streakAfter: 0,
      tokensBefore: 4,
      lastTwo: ['star_burst', 'dot_clap'],
      random: () => 0.5,
    });
    expect(plan.addToken).toBe(false);
    expect(plan.tokensAfter).toBe(4);
    expect(plan.variant).toBeNull();
    expect(plan.showParticles).toBe(false);
    expect(plan.dotAction).toBe('nod');
    expect(plan.haptic).toBe('light_single');
    expect(plan.durationMs).toBeLessThanOrEqual(700);
  });

  it('incorrect is neutral: no haptic, no celebration, short pause', () => {
    const plan = planReward({
      outcome: 'incorrect',
      streakAfter: 0,
      tokensBefore: 3,
      lastTwo: [],
    });
    expect(plan.haptic).toBe('none');
    expect(plan.variant).toBeNull();
    expect(plan.addToken).toBe(false);
    expect(plan.tokensAfter).toBe(3);
    expect(plan.durationMs).toBeLessThanOrEqual(600);
  });

  it('token exchange triggers when bar fills', () => {
    const plan = planReward({
      outcome: 'independent_correct',
      streakAfter: 2,
      tokensBefore: TOKEN_CAPACITY - 1,
      lastTwo: [],
      random: () => 0.2,
    });
    expect(plan.tokenExchange).toBe(true);
    expect(plan.tokensAfter).toBe(0);
    expect(plan.dotAction).toBe('dance');
    expect(plan.durationMs).toBeGreaterThanOrEqual(1800);
  });
});
