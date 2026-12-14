import { describe, expect, it } from 'vitest';
import {
  aggregateAnswerEvents,
  applyAnswer,
  countMissTries,
  emptyTotals,
  firstTryAccuracyPercent,
  MetricEvent,
} from './sessionMetrics';

describe('firstTryAccuracyPercent', () => {
  it('is null with no finished trials', () => {
    expect(firstTryAccuracyPercent(0, 0)).toBeNull();
  });

  it('uses first-try ÷ finished trials (ABA)', () => {
    expect(firstTryAccuracyPercent(3, 4)).toBe(75);
    expect(firstTryAccuracyPercent(2, 3)).toBe(67);
    expect(firstTryAccuracyPercent(0, 2)).toBe(0);
  });
});

describe('golden session — known taps → known totals', () => {
  it('3 first-try + 1 miss-then-correct', () => {
    let state = emptyTotals();
    const events: MetricEvent[] = [];
    let t = 1_700_000_000_000;

    const play = (correct: boolean, cardId: string) => {
      const result = applyAnswer(state, correct, t++, cardId);
      state = result.next;
      events.push(result.event);
    };

    play(true, 'apple');
    play(true, 'banana');
    play(false, 'carrot');
    play(true, 'carrot');
    play(true, 'donut');

    expect(state.totalCorrect).toBe(4);
    expect(state.correctFirstTry).toBe(3);
    expect(state.totalIncorrect).toBe(1);
    expect(firstTryAccuracyPercent(state.correctFirstTry, state.totalCorrect)).toBe(75);
    // Streak: apple=1, banana=2, miss→0, carrot after miss stays 0, donut first-try=1
    expect(state.currentStreak).toBe(1);
    expect(state.longestStreak).toBe(2);

    const aggregated = aggregateAnswerEvents(events);
    expect(aggregated.totalCorrect).toBe(4);
    expect(aggregated.correctFirstTry).toBe(3);
    expect(aggregated.totalIncorrect).toBe(1);
    expect(aggregated.longestStreak).toBe(2);
    expect(countMissTries(events)).toEqual({ try1: 1, try2: 0, try3: 0, try4plus: 0 });
  });

  it('stepped miss tries 1 then 2 then correct', () => {
    let state = emptyTotals();
    const events: MetricEvent[] = [];
    let t = 1000;

    for (const correct of [false, false, true] as const) {
      const result = applyAnswer(state, correct, t++, 'zebra');
      state = result.next;
      events.push(result.event);
    }

    expect(state.totalCorrect).toBe(1);
    expect(state.correctFirstTry).toBe(0);
    expect(state.totalIncorrect).toBe(2);
    expect(firstTryAccuracyPercent(1, 1)).toBe(100); // still 0% first-try for this trial
    expect(firstTryAccuracyPercent(state.correctFirstTry, state.totalCorrect)).toBe(0);
    expect(countMissTries(events)).toEqual({ try1: 1, try2: 1, try3: 0, try4plus: 0 });

    const eventTypes = events.map((e) => e.eventType);
    expect(eventTypes).toEqual(['incorrect', 'incorrect', 'correct_after_error']);
    expect(events[0].streakCount).toBe(1);
    expect(events[1].streakCount).toBe(2);
    // correct_after_error does not extend streak
    expect(events[2].streakCount).toBe(0);
    expect(state.currentStreak).toBe(0);
    expect(state.longestStreak).toBe(0);
  });

  it('first-try correct extends streak; correct after miss does not', () => {
    let state = emptyTotals();
    let t = 10;
    const play = (correct: boolean, cardId: string) => {
      const result = applyAnswer(state, correct, t++, cardId);
      state = result.next;
      return result.event;
    };

    expect(play(true, 'a').streakCount).toBe(1);
    expect(state.currentStreak).toBe(1);
    expect(play(true, 'b').streakCount).toBe(2);
    expect(play(true, 'c').streakCount).toBe(3);
    expect(state.currentStreak).toBe(3);
    expect(state.longestStreak).toBe(3);

    play(false, 'd');
    expect(state.currentStreak).toBe(0);

    const afterMiss = play(true, 'd');
    expect(afterMiss.eventType).toBe('correct_after_error');
    expect(afterMiss.streakCount).toBe(0);
    expect(state.currentStreak).toBe(0);
    expect(state.longestStreak).toBe(3);
    expect(state.correctFirstTry).toBe(3);
    expect(state.totalCorrect).toBe(4);
  });

  it('quit mid-deck keeps partial finished trials only', () => {
    let state = emptyTotals();
    let t = 5000;
    for (const card of ['a', 'b']) {
      const result = applyAnswer(state, true, t++, card);
      state = result.next;
    }
    // Kid quits — no more answers. Finished trials = 2.
    expect(state.totalCorrect).toBe(2);
    expect(state.correctFirstTry).toBe(2);
    expect(firstTryAccuracyPercent(state.correctFirstTry, state.totalCorrect)).toBe(100);
  });

  it('preserves event timestamps from capture time', () => {
    const t0 = 42_000;
    const { event } = applyAnswer(emptyTotals(), true, t0, 'milk');
    expect(event.timestampMs).toBe(t0);
  });

  it('ignores fade events in aggregation', () => {
    const events: MetricEvent[] = [
      { eventType: 'correct', cardId: 'a', streakCount: 1, timestampMs: 1 },
      { eventType: 'fade', cardId: 'b', streakCount: 0, timestampMs: 2 },
      { eventType: 'incorrect', cardId: 'c', streakCount: 1, timestampMs: 3 },
      { eventType: 'correct_after_error', cardId: 'c', streakCount: 0, timestampMs: 4 },
    ];
    const totals = aggregateAnswerEvents(events);
    expect(totals.totalCorrect).toBe(2);
    expect(totals.correctFirstTry).toBe(1);
    expect(totals.totalIncorrect).toBe(1);
    expect(totals.currentStreak).toBe(0);
    expect(totals.longestStreak).toBe(1);
  });
});
