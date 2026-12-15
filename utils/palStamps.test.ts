import { describe, expect, it } from 'vitest';
import type { CharacterId } from '../assets/rewards/castMeta';
import {
  ALL_PAL_STAMPS,
  isStampRowComplete,
  mergeStamp,
  pickStampToAward,
  resetStampRow,
  STAMP_ROW_SIZE,
} from './palStamps';

describe('pickStampToAward', () => {
  it('prefers empty silhouettes first', () => {
    const filled: CharacterId[] = ['zoom', 'pop'];
    const next = pickStampToAward(filled, 'pop', () => 0);
    expect(filled.includes(next)).toBe(false);
    expect(ALL_PAL_STAMPS).toContain(next);
  });

  it('fills the whole row eventually', () => {
    let filled: ReturnType<typeof mergeStamp> = [];
    let last: ReturnType<typeof pickStampToAward> | null = null;
    let seed = 0;
    for (let i = 0; i < 20; i++) {
      const next = pickStampToAward(filled, last, () => {
        seed = (seed * 17 + 5) % 1000;
        return seed / 1000;
      });
      filled = mergeStamp(filled, next);
      last = next;
      if (isStampRowComplete(filled)) break;
    }
    expect(filled.length).toBe(STAMP_ROW_SIZE);
    expect(isStampRowComplete(filled)).toBe(true);
  });
});

describe('mergeStamp / reset', () => {
  it('dedupes and resets', () => {
    expect(mergeStamp(['zoom'], 'zoom')).toEqual(['zoom']);
    expect(mergeStamp(['zoom'], 'gigi')).toEqual(['zoom', 'gigi']);
    expect(resetStampRow()).toEqual([]);
  });
});
