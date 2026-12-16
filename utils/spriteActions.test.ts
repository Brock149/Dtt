import { describe, expect, it } from 'vitest';
import { pickSpriteAction, SPRITE_ACTIONS } from '../assets/rewards/castMeta';

describe('pickSpriteAction', () => {
  it('returns a known action', () => {
    expect(SPRITE_ACTIONS).toContain(pickSpriteAction());
  });

  it('can avoid the last action', () => {
    const avoid = 'clap' as const;
    for (let i = 0; i < 20; i++) {
      expect(pickSpriteAction(avoid, () => i / 20)).not.toBe(avoid);
    }
  });
});

