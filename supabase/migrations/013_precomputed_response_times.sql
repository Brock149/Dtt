-- Migration 013: Accept precomputed avg response times in finalize_game_session
--
-- Problem: finalize_game_session computed avg_response_correct_ms and
-- avg_response_incorrect_ms by querying session_events at the moment the
-- function ran.  Because recordEvent calls are async fire-and-forget, some
-- of the last events of a session hadn't committed to the DB yet by the time
-- finalize ran — so those sessions ended up with null response times, and the
-- response-time chart went blank for recent sessions.
--
-- Fix: add two optional parameters so the game client can pass pre-computed
-- running averages (maintained in JS state throughout the session).  When
-- provided they are used directly; when absent (null) the function falls back
-- to the session_events query for backwards compatibility.
--
-- Run in Supabase SQL Editor after 012_track_all_cards.sql.

create or replace function public.finalize_game_session(
  p_session_id          uuid,
  p_total_correct       int,
  p_total_incorrect     int,
  p_correct_first_try   int,
  p_longest_streak      int,
  p_effective_deck_size int,
  p_avg_correct_ms      int default null,
  p_avg_incorrect_ms    int default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_avg_correct   int;
  v_avg_incorrect int;
  v_duration      int;
begin
  -- Use caller-supplied averages when available; they were tracked continuously
  -- in JS state so they include every event even if the final recordEvent RPCs
  -- haven't committed to the DB yet.
  if p_avg_correct_ms is not null then
    v_avg_correct := p_avg_correct_ms;
  else
    select round(avg(
      case when event_type in ('correct', 'correct_after_error')
            and response_time_ms > 0 then response_time_ms end
    ))::int
    into v_avg_correct
    from session_events
    where session_id = p_session_id;
  end if;

  if p_avg_incorrect_ms is not null then
    v_avg_incorrect := p_avg_incorrect_ms;
  else
    select round(avg(
      case when event_type = 'incorrect'
            and response_time_ms > 0 then response_time_ms end
    ))::int
    into v_avg_incorrect
    from session_events
    where session_id = p_session_id;
  end if;

  select extract(epoch from (now() - started_at))::int
  into v_duration
  from game_sessions
  where id = p_session_id;

  update game_sessions set
    ended_at                  = now(),
    total_correct             = p_total_correct,
    total_incorrect           = p_total_incorrect,
    correct_first_try         = p_correct_first_try,
    longest_streak            = p_longest_streak,
    effective_deck_size       = p_effective_deck_size,
    avg_response_correct_ms   = v_avg_correct,
    avg_response_incorrect_ms = v_avg_incorrect,
    duration_seconds          = v_duration
  where id = p_session_id;
end;
$$;
