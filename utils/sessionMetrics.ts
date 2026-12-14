/**
 * Pure ABA / DTT session metric helpers.
 * Accuracy = first-try correct ÷ finished trials (totalCorrect).
 * Incorrect presses are a separate count; they do not change the formula.
 */

export type AnswerKind = 'correct' | 'correct_after_error' | 'incorrect';

export interface SessionTotals {
  totalCorrect: number;
  totalIncorrect: number;
  correctFirstTry: number;
  currentStreak: number;
  longestStreak: number;
  wrongsOnCurrentCard: number;
}

export interface MetricEvent {
  eventType: AnswerKind | 'fade';
  cardId: string;
  streakCount: number;
  timestampMs: number;
}

export function emptyTotals(): SessionTotals {
  return {
    totalCorrect: 0,
    totalIncorrect: 0,
    correctFirstTry: 0,
    currentStreak: 0,
    longestStreak: 0,
    wrongsOnCurrentCard: 0,
  };
}

/** First-try accuracy as a percentage 0–100, or null when no finished trials. */
export function firstTryAccuracyPercent(
  correctFirstTry: number,
  totalCorrect: number,
): number | null {
  if (totalCorrect <= 0) return null;
  return Math.round((correctFirstTry / totalCorrect) * 100);
}

/**
 * Apply one answer against the stimulus card.
 * Returns updated totals plus the event that should be recorded.
 */
export function applyAnswer(
  state: SessionTotals,
  isCorrect: boolean,
  timestampMs: number,
  cardId: string,
): { next: SessionTotals; event: MetricEvent } {
  if (isCorrect) {
    // Reward + longest_streak only advance on first-try correct.
    // Miss already set currentStreak to 0; correct-after-error keeps it at 0.
    const isFirstAttempt = state.wrongsOnCurrentCard === 0;
    const currentStreak = isFirstAttempt ? state.currentStreak + 1 : 0;
    const longestStreak = Math.max(state.longestStreak, currentStreak);
    const next: SessionTotals = {
      ...state,
      totalCorrect: state.totalCorrect + 1,
      correctFirstTry: state.correctFirstTry + (isFirstAttempt ? 1 : 0),
      currentStreak,
      longestStreak,
      wrongsOnCurrentCard: 0,
    };
    return {
      next,
      event: {
        eventType: isFirstAttempt ? 'correct' : 'correct_after_error',
        cardId,
        // correct: first-try streak length; correct_after_error: 0 (not a streak hit)
        streakCount: currentStreak,
        timestampMs,
      },
    };
  }

  const missNumber = state.wrongsOnCurrentCard + 1;
  const next: SessionTotals = {
    ...state,
    totalIncorrect: state.totalIncorrect + 1,
    currentStreak: 0,
    wrongsOnCurrentCard: missNumber,
  };
  return {
    next,
    event: {
      eventType: 'incorrect',
      cardId,
      streakCount: missNumber,
      timestampMs,
    },
  };
}

/** Aggregate recorded answer events into session totals (ignores fade). */
export function aggregateAnswerEvents(events: MetricEvent[]): SessionTotals {
  let state = emptyTotals();
  for (const event of events) {
    if (event.eventType === 'fade') continue;
    if (event.eventType === 'incorrect') {
      state = {
        ...state,
        totalIncorrect: state.totalIncorrect + 1,
        currentStreak: 0,
        wrongsOnCurrentCard: event.streakCount,
      };
      continue;
    }
    if (event.eventType === 'correct_after_error') {
      // Never extend streak from a prompted/forced correct (even if older rows
      // stored a non-zero streak_count before this fix).
      state = {
        ...state,
        totalCorrect: state.totalCorrect + 1,
        currentStreak: 0,
        wrongsOnCurrentCard: 0,
      };
      continue;
    }
    const streak = event.streakCount;
    state = {
      ...state,
      totalCorrect: state.totalCorrect + 1,
      correctFirstTry: state.correctFirstTry + 1,
      currentStreak: streak,
      longestStreak: Math.max(state.longestStreak, streak),
      wrongsOnCurrentCard: 0,
    };
  }
  return state;
}

export interface MissTryBuckets {
  try1: number;
  try2: number;
  try3: number;
  try4plus: number;
}

/** Count incorrect presses by miss-try number (streak_count on incorrect events). */
export function countMissTries(events: MetricEvent[]): MissTryBuckets {
  const buckets: MissTryBuckets = { try1: 0, try2: 0, try3: 0, try4plus: 0 };
  for (const event of events) {
    if (event.eventType !== 'incorrect') continue;
    const n = event.streakCount;
    if (n <= 1) buckets.try1 += 1;
    else if (n === 2) buckets.try2 += 1;
    else if (n === 3) buckets.try3 += 1;
    else buckets.try4plus += 1;
  }
  return buckets;
}
