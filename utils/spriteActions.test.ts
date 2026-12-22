import { describe, expect, it } from 'vitest';
import {
  JUMP_JOY_DRAW_SCALE,
  PARKED_SPRITE_ACTIONS,
  pickJumpDuo,
  pickSpriteAction,
  SPRITE_ACTIONS,
  SPRITE_FPS,
  SQUAD,
} from '../assets/rewards/castMeta';
import { TIMING } from './rewardEngine';
import { makeSessionFinalePlan } from './rewardFinale';

describe('jump-joy playback', () => {
  it('plays faster loops without changing celebration hold timers', () => {
    expect(SPRITE_FPS).toBe(18);
    expect(JUMP_JOY_DRAW_SCALE).toBe(1.63125);
    expect(TIMING.independentTypical).toBe(1400);
    expect(TIMING.independentCap).toBe(1400);
    expect(TIMING.milestoneBurstMs).toBe(1400);
    expect(TIMING.promptedTypical).toBe(1400);
    expect(TIMING.presentMatchFirstMs).toBe(1400);
    expect(makeSessionFinalePlan().durationMs).toBe(3400);
    expect(makeSessionFinalePlan().showSquad).toBe(true);
  });
});

describe('pickSpriteAction', () => {
  it('only returns live jump-joy actions', () => {
    expect(SPRITE_ACTIONS).toEqual(['cheer-jump']);
    expect(SPRITE_ACTIONS).toContain(pickSpriteAction());
  });

  it('falls back to cheer-jump when avoid empties the pool', () => {
    expect(pickSpriteAction('cheer-jump')).toBe('cheer-jump');
  });

  it('keeps other dances parked (not in the live pool)', () => {
    for (const parked of PARKED_SPRITE_ACTIONS) {
      expect(SPRITE_ACTIONS).not.toContain(parked);
    }
  });
});

describe('pickJumpDuo', () => {
  it('picks two distinct pals from the jump set', () => {
    for (let i = 0; i < 40; i++) {
      const { lead, variant } = pickJumpDuo([], () => i / 40);
      expect(SQUAD).toContain(lead);
      expect(SQUAD).toContain(variant);
      expect(lead).not.toBe(variant);
    }
  });

  it('avoids immediate repeats of either of the last two', () => {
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
    expect(used.size).toBe(SQUAD.length);
  });
});
