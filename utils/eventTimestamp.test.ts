import { describe, expect, it } from 'vitest';

/**
 * Mirrors the QueuedEvent stamp + flush rule in gameStore:
 * flush must send the capture-time timestamp, never Date.now() at send time.
 */
type Queued = {
  eventType: string;
  timestampMs: number;
};

function stampEvent(eventType: string, timestampMs: number): Queued {
  return { eventType, timestampMs };
}

function flushTimestamps(queue: Queued[], _sendNowMs: number): number[] {
  return queue.map((e) => e.timestampMs);
}

describe('queued event timestamps', () => {
  it('flush keeps capture times even if wall clock moved', () => {
    const capture = [100, 150, 200];
    const queue = capture.map((t, i) => stampEvent(i === 1 ? 'incorrect' : 'correct', t));
    const flushed = flushTimestamps(queue, 999_999);
    expect(flushed).toEqual([100, 150, 200]);
  });
});
