import NetInfo from '@react-native-community/netinfo';
import { getDatabase } from './database';
import { supabase } from './supabase';

export type LocalSessionEvent = {
  id: string;
  session_id: string;
  event_type: string;
  card_id: string | null;
  response_time_ms: number | null;
  streak_count: number;
  timestamp_ms: number;
  card_label: string | null;
};

export type PendingFinalize = {
  session_id: string;
  total_correct: number;
  total_incorrect: number;
  correct_first_try: number;
  longest_streak: number;
  effective_deck_size: number;
  avg_correct_ms: number | null;
  avg_incorrect_ms: number | null;
};

let syncInFlight: Promise<void> | null = null;
let unsubscribeNetInfo: (() => void) | null = null;

export async function isOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected === true;
}

function logSync(message: string, detail?: unknown) {
  if (detail !== undefined) {
    console.warn(`[metrics] ${message}`, detail);
  } else {
    console.warn(`[metrics] ${message}`);
  }
}

/** Persist an event locally for later upload (synced = 0). */
export async function persistUnsyncedEvent(event: LocalSessionEvent): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO session_events
      (id, session_id, event_type, card_id, response_time_ms, streak_count, timestamp_ms, card_label, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      event.id,
      event.session_id,
      event.event_type,
      event.card_id,
      event.response_time_ms,
      event.streak_count,
      event.timestamp_ms,
      event.card_label,
    ],
  );
}

/** Queue a finalize payload so quit / offline still gets ended_at + averages. */
export async function persistPendingFinalize(payload: PendingFinalize): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO pending_finalizes
      (session_id, total_correct, total_incorrect, correct_first_try, longest_streak,
       effective_deck_size, avg_correct_ms, avg_incorrect_ms, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      payload.session_id,
      payload.total_correct,
      payload.total_incorrect,
      payload.correct_first_try,
      payload.longest_streak,
      payload.effective_deck_size,
      payload.avg_correct_ms,
      payload.avg_incorrect_ms,
    ],
  );
}

/** Mark a queued finalize as uploaded after a successful RPC. */
export async function markFinalizeSynced(sessionId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE pending_finalizes SET synced = 1 WHERE session_id = ?`, [sessionId]);
}

async function uploadEvent(row: LocalSessionEvent): Promise<boolean> {
  const { error } = await supabase.rpc('record_session_event', {
    p_session_id: row.session_id,
    p_event_type: row.event_type,
    p_card_id: row.card_id,
    p_response_time_ms: row.response_time_ms,
    p_streak_count: row.streak_count,
    p_timestamp_ms: row.timestamp_ms,
    p_card_label: row.card_label,
  });
  if (error) {
    logSync('retry record_session_event failed', error.message);
    return false;
  }
  return true;
}

async function uploadFinalize(row: PendingFinalize): Promise<boolean> {
  const { error } = await supabase.rpc('finalize_game_session', {
    p_session_id: row.session_id,
    p_total_correct: row.total_correct,
    p_total_incorrect: row.total_incorrect,
    p_correct_first_try: row.correct_first_try,
    p_longest_streak: row.longest_streak,
    p_effective_deck_size: row.effective_deck_size,
    p_avg_correct_ms: row.avg_correct_ms,
    p_avg_incorrect_ms: row.avg_incorrect_ms,
  });
  if (error) {
    logSync('retry finalize_game_session failed', error.message);
    return false;
  }
  return true;
}

/** Upload all locally queued events and finalizes. Safe to call often. */
export async function flushUnsyncedMetrics(): Promise<{ events: number; finalizes: number }> {
  if (syncInFlight) {
    await syncInFlight;
    return { events: 0, finalizes: 0 };
  }

  syncInFlight = (async () => {
    if (!(await isOnline())) return;

    const db = await getDatabase();

    const events = await db.getAllAsync<LocalSessionEvent>(
      `SELECT id, session_id, event_type, card_id, response_time_ms, streak_count,
              timestamp_ms, card_label
       FROM session_events WHERE synced = 0 ORDER BY timestamp_ms ASC`,
    );

    for (const row of events) {
      const ok = await uploadEvent(row);
      if (ok) {
        await db.runAsync(`UPDATE session_events SET synced = 1 WHERE id = ?`, [row.id]);
      }
    }

    const finalizes = await db.getAllAsync<PendingFinalize>(
      `SELECT session_id, total_correct, total_incorrect, correct_first_try, longest_streak,
              effective_deck_size, avg_correct_ms, avg_incorrect_ms
       FROM pending_finalizes WHERE synced = 0`,
    );

    for (const row of finalizes) {
      const ok = await uploadFinalize(row);
      if (ok) {
        await db.runAsync(`UPDATE pending_finalizes SET synced = 1 WHERE session_id = ?`, [
          row.session_id,
        ]);
      }
    }
  })();

  try {
    await syncInFlight;
  } finally {
    syncInFlight = null;
  }

  // Counts are best-effort for callers; re-query would race. Return zeros after await.
  return { events: 0, finalizes: 0 };
}

/** Start NetInfo listener that retries the durable queue when connectivity returns. */
export function startMetricsSyncListener(): () => void {
  if (unsubscribeNetInfo) return unsubscribeNetInfo;

  void flushUnsyncedMetrics().catch((err) => logSync('initial flush failed', err));

  unsubscribeNetInfo = NetInfo.addEventListener((state) => {
    if (state.isConnected) {
      void flushUnsyncedMetrics().catch((err) => logSync('connectivity flush failed', err));
    }
  });

  return () => {
    unsubscribeNetInfo?.();
    unsubscribeNetInfo = null;
  };
}
