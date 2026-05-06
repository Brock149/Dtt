-- Migration 011: Fix card-level accuracy reporting
--
-- Problems fixed:
--  1. session_events.event_type CHECK constraint only allowed ('correct','incorrect','fade','skip').
--     The new 'correct_after_error' event type (correct match after a prior wrong press on the same
--     card) violated this constraint → inserts failed silently → card mastery stopped updating.
--  2. get_card_accuracy_report and get_card_accuracies counted raw event rows as "total shown",
--     which mixed wrong-press counts with trial counts and produced inflated incorrect numbers.
--     New formula: total_shown = trials = correct + correct_after_error events.
--  3. finalize_game_session averaged response times only from 'correct' events; now also includes
--     'correct_after_error' for the correct-response metric.
--  4. get_card_accuracy_report now returns up to 200 cards (was 30) so the caller can show
--     both worst-first and best-first lists from the same result set.
--
-- Run in Supabase SQL Editor after 010_live_session_updates.sql.

-- ============================================================
-- 1. Expand event_type CHECK constraint
--    Drop dynamically to handle any auto-generated constraint name.
-- ============================================================

do $$
declare
  r record;
begin
  for r in
    select conname
    from   pg_constraint
    where  conrelid = 'public.session_events'::regclass
      and  contype  = 'c'
      and  pg_get_constraintdef(oid) like '%event_type%'
  loop
    execute format('alter table public.session_events drop constraint %I', r.conname);
  end loop;
end;
$$;

alter table public.session_events
  add constraint session_events_event_type_check
  check (event_type in ('correct', 'incorrect', 'fade', 'skip', 'correct_after_error'));

-- ============================================================
-- 2. Fix finalize_game_session — include correct_after_error
--    in the avg correct response time calculation
-- ============================================================

create or replace function public.finalize_game_session(
  p_session_id          uuid,
  p_total_correct       int,
  p_total_incorrect     int,
  p_correct_first_try   int,
  p_longest_streak      int,
  p_effective_deck_size int
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_avg_correct   int;
  v_avg_incorrect int;
  v_duration      int;
begin
  select
    round(avg(case when event_type in ('correct', 'correct_after_error') and response_time_ms > 0 then response_time_ms end))::int,
    round(avg(case when event_type = 'incorrect'                         and response_time_ms > 0 then response_time_ms end))::int
  into v_avg_correct, v_avg_incorrect
  from session_events
  where session_id = p_session_id;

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

-- ============================================================
-- 3. Fix get_card_accuracies (used by the game-app Reports tab)
--
--  ABA DTT trial model:
--    total_shown  = correct + correct_after_error  (one per card presentation)
--    correct      = 'correct' events               (first-try correct)
--    incorrect    = 'correct_after_error' events   (needed a retry)
--    accuracy     = correct / total_shown
--    avg_response = includes both correct & correct_after_error response times
-- ============================================================

create or replace function public.get_card_accuracies(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         se.card_id,
         count(case when se.event_type in ('correct', 'correct_after_error') then 1 end)::int  as total,
         count(case when se.event_type = 'correct'             then 1 end)::int                as correct,
         count(case when se.event_type = 'correct_after_error' then 1 end)::int                as incorrect,
         round(
           count(case when se.event_type = 'correct' then 1 end)::numeric /
           nullif(count(case when se.event_type in ('correct', 'correct_after_error') then 1 end), 0) * 100,
           1
         )                                                                                      as accuracy,
         round(
           avg(case when se.event_type in ('correct', 'correct_after_error') and se.response_time_ms > 0
                    then se.response_time_ms end)::numeric
         )                                                                                      as avg_response_ms
       from session_events se
       join game_sessions gs on gs.id = se.session_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect', 'correct_after_error')
         and se.card_id is not null
       group by se.card_id
     ) d),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 4. Fix get_card_accuracy_report (used by the admin-app Reports tab)
--
--  Same ABA DTT trial model as above, plus card labels and dataset name.
--  Limit raised from 30 → 200 so callers can render both worst-first
--  and best-first lists from a single result set.
-- ============================================================

create or replace function public.get_card_accuracy_report(
  p_profile_id uuid,
  p_limit      int default 200
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         se.card_id,
         c.label                                                                                    as card_label,
         d.name                                                                                     as dataset_name,
         count(case when se.event_type in ('correct', 'correct_after_error') then 1 end)::int      as total_shown,
         count(case when se.event_type = 'correct'             then 1 end)::int                    as correct,
         count(case when se.event_type = 'correct_after_error' then 1 end)::int                    as incorrect,
         round(
           count(case when se.event_type = 'correct' then 1 end)::numeric /
           nullif(count(case when se.event_type in ('correct', 'correct_after_error') then 1 end), 0) * 100,
           1
         )                                                                                          as accuracy,
         round(avg(case when se.response_time_ms > 0 then se.response_time_ms end))::int          as avg_response_ms,
         round(avg(case when se.event_type in ('correct', 'correct_after_error')
                         and se.response_time_ms > 0 then se.response_time_ms end))::int          as avg_correct_ms,
         round(avg(case when se.event_type = 'incorrect'
                         and se.response_time_ms > 0 then se.response_time_ms end))::int          as avg_incorrect_ms
       from session_events se
       join game_sessions  gs on gs.id       = se.session_id
       left join cards      c  on c.id        = se.card_id
       left join datasets   d  on d.id        = c.dataset_id
       where gs.profile_id       = p_profile_id
         and se.event_type in ('correct', 'incorrect', 'correct_after_error')
         and se.card_id is not null
       group by se.card_id, c.label, d.name
       order by accuracy asc
       limit p_limit
     ) d),
    '[]'::json
  );
end;
$$;
