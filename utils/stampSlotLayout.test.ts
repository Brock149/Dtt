import { describe, expect, it } from 'vitest';
import { fallbackStampSlotCenter, STAMP_SLOT_GAP, STAMP_SLOT_SIZE } from './stampSlotLayout';
import { SQUAD } from '../assets/rewards/castMeta';

describe('fallbackStampSlotCenter', () => {
  it('puts Zoom on the left of the centered stamp group, not the screen edge', () => {
    const width = 800;
    const height = 400;
    const zoom = fallbackStampSlotCenter('zoom', width, height);
    const wiggle = fallbackStampSlotCenter('wiggle', width, height);
    const rowWidth =
      SQUAD.length * STAMP_SLOT_SIZE + (SQUAD.length - 1) * STAMP_SLOT_GAP;
    const startX = (width - rowWidth) / 2;

    expect(zoom.x).toBeCloseTo(startX + STAMP_SLOT_SIZE / 2, 5);
    expect(zoom.x).toBeGreaterThan(width * 0.2);
    expect(wiggle.x).toBeGreaterThan(zoom.x);
    expect(zoom.y).toBeGreaterThan(height * 0.8);
  });
});
