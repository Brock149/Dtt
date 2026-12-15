import { describe, expect, it } from 'vitest';
import { computeCardLayout } from './cardLayout';

describe('computeCardLayout', () => {
  it('fits 10 cards on a small landscape phone play area', () => {
    // iPhone SE-ish landscape play area under HUD
    const layout = computeCardLayout({
      count: 10,
      areaWidth: 480,
      areaHeight: 260,
      roomy: false,
    });
    expect(layout.cols * layout.rows).toBeGreaterThanOrEqual(10);
    const usedW = layout.cols * layout.cardWidth + (layout.cols + 1) * layout.gap;
    const usedH = layout.rows * layout.cardHeight + (layout.rows + 1) * layout.gap;
    expect(usedW).toBeLessThanOrEqual(480 + 1);
    expect(usedH).toBeLessThanOrEqual(260 + 1);
    expect(layout.cardWidth).toBeGreaterThanOrEqual(36);
  });

  it('fits 10 cards on an iPad-size play area without huge overflow', () => {
    const layout = computeCardLayout({
      count: 10,
      areaWidth: 900,
      areaHeight: 620,
      roomy: true,
    });
    const usedW = layout.cols * layout.cardWidth + (layout.cols + 1) * layout.gap;
    const usedH = layout.rows * layout.cardHeight + (layout.rows + 1) * layout.gap;
    expect(usedW).toBeLessThanOrEqual(900 + 1);
    expect(usedH).toBeLessThanOrEqual(620 + 1);
    expect(layout.cardWidth).toBeGreaterThan(80);
  });

  it('packs 6 and 8 cleanly', () => {
    for (const count of [6, 8]) {
      const layout = computeCardLayout({
        count,
        areaWidth: 520,
        areaHeight: 280,
      });
      const usedH = layout.rows * layout.cardHeight + (layout.rows + 1) * layout.gap;
      expect(usedH).toBeLessThanOrEqual(280 + 1);
      expect(layout.cardWidth).toBeGreaterThan(40);
    }
  });
});
