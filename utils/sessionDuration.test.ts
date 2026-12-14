import { describe, expect, it } from 'vitest';
import { formatSeconds, formatSessionLogDuration } from './sessionDuration';

describe('formatSessionLogDuration', () => {
  it('shows finalized durations including 0s', () => {
    expect(formatSessionLogDuration(3)).toEqual({ text: '3s', incomplete: false });
    expect(formatSessionLogDuration(0)).toEqual({ text: '0s', incomplete: false });
    expect(formatSessionLogDuration(125)).toEqual({ text: '2m 5s', incomplete: false });
  });

  it('labels never-closed sessions as incomplete (not —)', () => {
    expect(formatSessionLogDuration(null)).toEqual({
      text: 'incomplete',
      incomplete: true,
    });
    expect(formatSessionLogDuration(undefined)).toEqual({
      text: 'incomplete',
      incomplete: true,
    });
  });

  it('uses last-event fallback estimate when still open', () => {
    expect(formatSessionLogDuration(null, { fallbackSeconds: 47 })).toEqual({
      text: 'incomplete (~47s)',
      incomplete: true,
    });
  });

  it('formatSeconds helper', () => {
    expect(formatSeconds(9)).toBe('9s');
    expect(formatSeconds(60)).toBe('1m 0s');
  });
});
