import { describe, expect, it } from 'vitest';
import { semitoneRate, PROMPTED_VOLUME } from './soundMath';

describe('semitoneRate', () => {
  it('returns 1 at 0 semitones', () => {
    expect(semitoneRate(0)).toBeCloseTo(1, 5);
  });

  it('climbs ~1 semitone at pitchSemitones=1', () => {
    expect(semitoneRate(1)).toBeCloseTo(Math.pow(2, 1 / 12), 5);
  });

  it('caps at +5 semitones', () => {
    expect(semitoneRate(9)).toBeCloseTo(Math.pow(2, 5 / 12), 5);
  });
});

describe('prompted volume', () => {
  it('is about −6 dB vs unity (0.5 linear)', () => {
    expect(PROMPTED_VOLUME).toBeCloseTo(0.5, 2);
    expect(20 * Math.log10(PROMPTED_VOLUME)).toBeCloseTo(-6, 0);
  });
});
