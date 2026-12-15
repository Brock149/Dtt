import { describe, expect, it } from 'vitest';
import {
  beginOverlay,
  canStartDrag,
  endOverlay,
  initialInteractionState,
  markExchangeSkippable,
  setDragging,
  shouldUseFullscreenGestureBlocker,
  showSkipControl,
} from './rewardInteraction';

describe('rewardInteraction (drag vs exchange)', () => {
  it('never uses a fullscreen gesture blocker', () => {
    let s = beginOverlay(initialInteractionState(), { tokenExchange: true });
    expect(shouldUseFullscreenGestureBlocker(s)).toBe(false);
    s = markExchangeSkippable(s);
    expect(shouldUseFullscreenGestureBlocker(s)).toBe(false);
  });

  it('clears dragging and bumps dragEpoch when exchange ends', () => {
    let s = beginOverlay(initialInteractionState(), { tokenExchange: true });
    s = setDragging(s, true); // should be forced false during exchange
    expect(s.dragging).toBe(false);
    s = markExchangeSkippable(s);
    expect(showSkipControl(s)).toBe(true);
    const ended = endOverlay(s);
    expect(ended.phase).toBe('none');
    expect(ended.dragging).toBe(false);
    expect(ended.dragEpoch).toBe(s.dragEpoch + 1);
    expect(canStartDrag(ended)).toBe(true);
  });

  it('allows drag after tap-to-skip and after normal juice', () => {
    let s = beginOverlay(initialInteractionState(), { tokenExchange: true });
    s = markExchangeSkippable(s);
    s = endOverlay(s); // skip path
    expect(canStartDrag(s)).toBe(true);

    s = beginOverlay(s, { tokenExchange: false });
    expect(canStartDrag(s)).toBe(true); // non-blocking juice
    s = endOverlay(s);
    expect(canStartDrag(s)).toBe(true);
  });

  it('blocks drag only while exchange phases are active', () => {
    let s = beginOverlay(initialInteractionState(), { tokenExchange: true });
    expect(canStartDrag(s)).toBe(false);
    s = markExchangeSkippable(s);
    expect(canStartDrag(s)).toBe(false);
  });
});
