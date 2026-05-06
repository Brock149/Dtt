-- 010_live_session_updates.sql
-- Adds a lightweight RPC to push running totals into game_sessions after every
-- correct / incorrect answer. This keeps the reporting tables current mid-game
-- without requiring the session to be finalized first.
-- The more expensive avg_response_* and duration_seconds fields are still
-- computed only in finalize_game_session so we don't run heavy aggregations
-- on every single keypress.

create or replace function public.update_session_progress(
  p_session_id          uuid,
  p_total_correct       int,
  p_total_incorrect     int,
  p_correct_first_try   int,
  p_longest_streak      int,
  p_effective_deck_size int
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.game_sessions set
    total_correct       = p_total_correct,
    total_incorrect     = p_total_incorrect,
    correct_first_try   = p_correct_first_try,
    longest_streak      = p_longest_streak,
    effective_deck_size = p_effective_deck_size
  where id = p_session_id;
end;
$$;
