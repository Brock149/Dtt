-- Migration 008: Retroactively finalize sessions that were never closed
-- Sessions exist in game_sessions but total_correct / total_incorrect are 0
-- because finalize_game_session was never called (player quit, crashed, etc.).
-- This script computes those stats from session_events and writes them back.
-- Run in Supabase SQL Editor after 007_include_partial_sessions.sql.

DO $$
DECLARE
  sess            RECORD;
  v_correct       int;
  v_incorrect     int;
  v_first_try     int;
  v_longest       int;
  v_avg_c         int;
  v_avg_i         int;
  v_last_ms       bigint;
  v_duration      int;
  v_ended         timestamptz;
BEGIN
  -- Process every session that has session_events but has never been properly finalized.
  -- "Never finalized" = total_correct + total_incorrect = 0 AND events exist,
  -- OR ended_at IS NULL but events exist.
  FOR sess IN
    SELECT gs.id, gs.started_at
    FROM game_sessions gs
    WHERE (gs.ended_at IS NULL OR (gs.total_correct = 0 AND gs.total_incorrect = 0))
      AND EXISTS (
        SELECT 1 FROM session_events se
        WHERE se.session_id = gs.id
          AND se.event_type IN ('correct', 'incorrect')
      )
  LOOP
    -- ── Correct / incorrect counts ─────────────────────────────────────────
    SELECT
      count(*) FILTER (WHERE event_type = 'correct'),
      count(*) FILTER (WHERE event_type = 'incorrect')
    INTO v_correct, v_incorrect
    FROM session_events
    WHERE session_id = sess.id;

    -- ── First-try rate: for each card, was the very first attempt correct? ──
    SELECT count(*) INTO v_first_try
    FROM (
      SELECT DISTINCT ON (card_id)
        card_id, event_type
      FROM session_events
      WHERE session_id    = sess.id
        AND event_type   IN ('correct', 'incorrect')
        AND card_id IS NOT NULL
      ORDER BY card_id, timestamp_ms ASC
    ) first_per_card
    WHERE event_type = 'correct';

    -- ── Longest streak ────────────────────────────────────────────────────
    SELECT coalesce(max(streak_count), 0) INTO v_longest
    FROM session_events
    WHERE session_id = sess.id AND event_type = 'correct';

    -- ── Avg response times ────────────────────────────────────────────────
    SELECT
      round(avg(response_time_ms) FILTER (WHERE event_type = 'correct'   AND response_time_ms > 0))::int,
      round(avg(response_time_ms) FILTER (WHERE event_type = 'incorrect' AND response_time_ms > 0))::int
    INTO v_avg_c, v_avg_i
    FROM session_events
    WHERE session_id = sess.id;

    -- ── ended_at / duration from last event timestamp ─────────────────────
    SELECT max(timestamp_ms) INTO v_last_ms
    FROM session_events
    WHERE session_id = sess.id;

    IF v_last_ms IS NOT NULL AND v_last_ms > 0 THEN
      v_ended    := to_timestamp(v_last_ms / 1000.0);
      v_duration := extract(epoch from (v_ended - sess.started_at))::int;
    ELSE
      v_ended    := now();
      v_duration := 0;
    END IF;

    UPDATE game_sessions SET
      ended_at                  = v_ended,
      total_correct             = v_correct,
      total_incorrect           = v_incorrect,
      correct_first_try         = coalesce(v_first_try, 0),
      longest_streak            = v_longest,
      avg_response_correct_ms   = v_avg_c,
      avg_response_incorrect_ms = v_avg_i,
      duration_seconds          = v_duration
    WHERE id = sess.id;

  END LOOP;

  RAISE NOTICE 'Retroactive session fix complete.';
END $$;
