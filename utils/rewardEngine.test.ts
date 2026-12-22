import { describe, expect, it } from 'vitest';
import {
  applyTokenGain,
  CELEBRATION_POOL,
  classifyOutcome,
  pickJumpDuo,
  planReward,
  resolveStreakMilestone,
  PARTY_METER_CAPACITY,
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
  });

  it('marks wrong selections as incorrect', () => {
    expect(classifyOutcome({ isCorrect: false, wrongsOnCurrentCard: 0 })).toBe(
      'incorrect'
    );
  });
});

describe('pickJumpDuo (jump-joy cast rotation)', () => {
  it('never immediately repeats either of the last two', () => {
    let lastTwo: ReturnType<typeof pickJumpDuo>['nextLastTwo'] = [];
    for (let i = 0; i < 60; i++) {
      const { lead, variant, nextLastTwo } = pickJumpDuo(lastTwo, () => 0.37);
      if (lastTwo.length === 2) {
        expect(lastTwo.includes(lead)).toBe(false);
        expect(lastTwo.includes(variant)).toBe(false);
      }
      lastTwo = nextLastTwo;
    }
  });

  it('can eventually use every jump-set pal', () => {
    const used = new Set<string>();
    let lastTwo: ReturnType<typeof pickJumpDuo>['nextLastTwo'] = [];
    let seed = 0;
    for (let i = 0; i < 400; i++) {
      const { lead, variant, nextLastTwo } = pickJumpDuo(lastTwo, () => {
        seed = (seed * 17 + 3) % 1000;
        return seed / 1000;
      });
      used.add(lead);
      used.add(variant);
      lastTwo = nextLastTwo;
    }
    expect(used.size).toBe(CELEBRATION_POOL.length);
  });
});

describe('resolveStreakMilestone', () => {
  it('fires at 3 / 5 / 10 and every +5 after', () => {
    expect(resolveStreakMilestone(3)).toBe(3);
    expect(resolveStreakMilestone(5)).toBe(5);
    expect(resolveStreakMilestone(10)).toBe(10);
    expect(resolveStreakMilestone(15)).toBe('plus5');
  });
});

describe('applyTokenGain (Party meter)', () => {
  it('fills then exchanges at capacity', () => {
    let tokens = 0;
    for (let i = 0; i < PARTY_METER_CAPACITY - 1; i++) {
      const r = applyTokenGain(tokens);
      expect(r.exchanged).toBe(false);
      tokens = r.tokens;
    }
    const exchange = applyTokenGain(tokens);
    expect(exchange.exchanged).toBe(true);
    expect(exchange.tokens).toBe(0);
  });

  it('respects a custom capacity (preset corrects_to_gift)', () => {
    expect(applyTokenGain(2, 3).exchanged).toBe(true);
    expect(applyTokenGain(1, 3).exchanged).toBe(false);
  });
});

describe('planReward Party Arcade', () => {
  it('independent correct is a BIG visible moment with a 2-pal jump duo', () => {
    const plan = planReward({
      outcome: 'independent_correct',
      streakAfter: 1,
      tokensBefore: 0,
      lastTwo: [],
      random: () => 0.1,
    });
    expect(plan.showConfettiCannons).toBe(true);
    expect(plan.characterScale).toBeGreaterThanOrEqual(0.35);
    expect(plan.durationMs).toBeGreaterThanOrEqual(1400);
    expect(plan.wordPop).toBeTruthy();
    expect(plan.particleCount).toBeGreaterThanOrEqual(40);
    expect(plan.lead).not.toBeNull();
    expect(plan.variant).not.toBeNull();
    expect(plan.variant).not.toBe(plan.lead);
    expect(CELEBRATION_POOL).toContain(plan.lead!);
    expect(CELEBRATION_POOL).toContain(plan.variant!);
    expect(plan.showSquad).toBe(false);
  });

  it('prompted/after-error uses Zoom good-try and Good try!', () => {
    const plan = planReward({
      outcome: 'prompted_or_after_error_correct',
      streakAfter: 0,
      tokensBefore: 4,
      lastTwo: [],
      random: () => 0.5,
    });
    expect(plan.addToken).toBe(false);
    expect(plan.showConfettiCannons).toBe(false);
    expect(plan.wordPop).toBe('Good try!');
    expect(plan.characterScale).toBeGreaterThan(0.2);
    expect(plan.lead).toBe('zoom');
    expect(plan.variant).toBeNull();
    expect(plan.durationMs).toBe(1400);
  });

  it('incorrect is neutral', () => {
    const plan = planReward({
      outcome: 'incorrect',
      streakAfter: 0,
      tokensBefore: 3,
      lastTwo: [],
    });
    expect(plan.haptic).toBe('none');
    expect(plan.showConfettiCannons).toBe(false);
    expect(plan.wordPop).toBeNull();
    expect(plan.lead).toBeNull();
  });

  it('streak milestones are brief center bursts; meter-full is Party Present', () => {
    const s3 = planReward({
      outcome: 'independent_correct',
      streakAfter: 3,
      tokensBefore: 0,
      lastTwo: [],
      random: () => 0.2,
    });
    expect(s3.centerMilestoneBurst).toBe(true);
    expect(s3.showPresent).toBe(false);
    expect(s3.durationMs).toBe(1400);
    // Levels still computed for A/B even when rewardConfig.edgeFire is off.
    expect(s3.edgeFireLevel).toBeGreaterThanOrEqual(1);

    const full = planReward({
      outcome: 'independent_correct',
      streakAfter: 2,
      tokensBefore: PARTY_METER_CAPACITY - 1,
      lastTwo: [],
      random: () => 0.2,
    });
    expect(full.tokenExchange).toBe(true);
    expect(full.showPresent).toBe(true);
    // Present is a bonus after normal juice — not a squad replacement.
    expect(full.showSquad).toBe(false);
    expect(full.centerMilestoneBurst).toBe(false);
    expect(full.durationMs).toBe(1400);
    expect(full.pitchSemitones).toBe(0);
    expect(full.showFireworks).toBe(false);
  });

  it('never climbs pitch on independent streak', () => {
    const plan = planReward({
      outcome: 'independent_correct',
      streakAfter: 8,
      tokensBefore: 0,
      lastTwo: [],
      random: () => 0.2,
    });
    expect(plan.pitchSemitones).toBe(0);
  });
});
