-- Migration 006: Comprehensive reporting data
-- Adds missing session columns and rich reporting RPCs
-- Run in Supabase SQL Editor after 005_fix_remaining_recursion.sql

-- ============================================================
-- ADD MISSING COLUMNS TO game_sessions
-- ============================================================

alter table public.game_sessions
  add column if not exists shuffle_mode          boolean not null default false,
  add column if not exists messy_tilt            boolean not null default false,
  add column if not exists messy_sideways        boolean not null default false,
  add column if not exists avg_response_correct_ms  int,
  add column if not exists avg_response_incorrect_ms int,
  add column if not exists duration_seconds      int;

-- ============================================================
-- UPDATE create_game_session — accept new session fields
-- ============================================================

create or replace function public.create_game_session(
  p_profile_id          uuid,
  p_dataset_id          uuid    default null,
  p_game_mode           text    default 'standard',
  p_num_pairs           int     default 2,
  p_messy               boolean default false,
  p_messy_tilt          boolean default false,
  p_messy_sideways      boolean default false,
  p_shuffle_mode        boolean default false,
  p_fade_percentage     int     default 50
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_session game_sessions%rowtype;
begin
  insert into game_sessions (
    profile_id, dataset_id, game_mode, num_pairs,
    messy, messy_tilt, messy_sideways, shuffle_mode,
    fade_percentage, effective_deck_size
  )
  values (
    p_profile_id, p_dataset_id, p_game_mode, p_num_pairs,
    p_messy, p_messy_tilt, p_messy_sideways, p_shuffle_mode,
    p_fade_percentage, p_num_pairs
  )
  returning * into v_session;

  return row_to_json(v_session);
end;
$$;

-- ============================================================
-- UPDATE finalize_game_session — auto-compute response times + duration
-- ============================================================

create or replace function public.finalize_game_session(
  p_session_id       uuid,
  p_total_correct    int,
  p_total_incorrect  int,
  p_correct_first_try int,
  p_longest_streak   int,
  p_effective_deck_size int
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_avg_correct   int;
  v_avg_incorrect int;
  v_duration      int;
begin
  -- Compute avg response times from already-stored session events
  select
    round(avg(case when event_type = 'correct'   and response_time_ms > 0 then response_time_ms end))::int,
    round(avg(case when event_type = 'incorrect' and response_time_ms > 0 then response_time_ms end))::int
  into v_avg_correct, v_avg_incorrect
  from session_events
  where session_id = p_session_id;

  -- Compute duration from started_at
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
-- UPDATE get_session_history — include new fields
-- ============================================================

create or replace function public.get_session_history(p_profile_id uuid, p_limit int default 50)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s))
     from (
       select
         id, started_at, ended_at, game_mode, num_pairs,
         messy, messy_tilt, messy_sideways, shuffle_mode,
         fade_percentage, total_correct, total_incorrect,
         correct_first_try, longest_streak, effective_deck_size,
         avg_response_correct_ms, avg_response_incorrect_ms, duration_seconds
       from game_sessions
       where profile_id = p_profile_id and ended_at is not null
       order by started_at desc
       limit p_limit
     ) s),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- get_client_report_summary — all high-level stats in one call
-- ============================================================

create or replace function public.get_client_report_summary(
  p_profile_id uuid,
  p_days       int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_sessions            int;
  v_total_trials        int;
  v_total_correct       int;
  v_total_incorrect     int;
  v_correct_first_try   int;
  v_best_streak         int;
  v_avg_streak          numeric;
  v_avg_correct_ms      numeric;
  v_avg_incorrect_ms    numeric;
  v_avg_duration_sec    numeric;
  v_messy_sessions      int;
  v_shuffle_sessions    int;
begin
  -- Session-level aggregates
  select
    count(*),
    coalesce(sum(total_correct), 0),
    coalesce(sum(total_incorrect), 0),
    coalesce(sum(correct_first_try), 0),
    coalesce(max(longest_streak), 0),
    coalesce(avg(longest_streak), 0),
    coalesce(avg(avg_response_correct_ms), 0),
    coalesce(avg(avg_response_incorrect_ms), 0),
    coalesce(avg(duration_seconds), 0),
    coalesce(sum(case when messy    then 1 else 0 end), 0),
    coalesce(sum(case when shuffle_mode then 1 else 0 end), 0)
  into
    v_sessions, v_total_correct, v_total_incorrect, v_correct_first_try,
    v_best_streak, v_avg_streak, v_avg_correct_ms, v_avg_incorrect_ms,
    v_avg_duration_sec, v_messy_sessions, v_shuffle_sessions
  from game_sessions
  where profile_id = p_profile_id
    and ended_at is not null
    and started_at >= now() - (p_days || ' days')::interval;

  v_total_trials := v_total_correct + v_total_incorrect;

  return json_build_object(
    'sessions',              v_sessions,
    'totalCorrect',          v_total_correct,
    'totalIncorrect',        v_total_incorrect,
    'totalTrials',           v_total_trials,
    'correctFirstTry',       v_correct_first_try,
    'avgAccuracy',           case when v_total_trials > 0
                               then round(v_total_correct::numeric / v_total_trials * 100, 1)
                               else 0 end,
    'firstTryRate',          case when v_total_correct > 0
                               then round(v_correct_first_try::numeric / v_total_correct * 100, 1)
                               else 0 end,
    'errorCorrectionRate',   case when v_total_correct > 0
                               then round((v_total_correct - v_correct_first_try)::numeric / v_total_correct * 100, 1)
                               else 0 end,
    'bestStreak',            v_best_streak,
    'avgStreak',             round(v_avg_streak, 1),
    'avgCorrectResponseMs',  round(v_avg_correct_ms)::int,
    'avgIncorrectResponseMs', round(v_avg_incorrect_ms)::int,
    'avgSessionDurationSec', round(v_avg_duration_sec)::int,
    'messySessions',         v_messy_sessions,
    'shuffleSessions',       v_shuffle_sessions,
    'days',                  p_days
  );
end;
$$;

-- ============================================================
-- get_session_series — per-session accuracy for line chart
-- ============================================================

create or replace function public.get_session_series(
  p_profile_id uuid,
  p_days       int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s) order by s.started_at)
     from (
       select
         id,
         started_at,
         game_mode,
         num_pairs,
         messy,
         shuffle_mode,
         total_correct,
         total_incorrect,
         correct_first_try,
         longest_streak,
         duration_seconds,
         avg_response_correct_ms,
         avg_response_incorrect_ms,
         case when (total_correct + total_incorrect) > 0
           then round(total_correct::numeric / (total_correct + total_incorrect) * 100, 1)
           else 0 end as accuracy,
         case when total_correct > 0
           then round(correct_first_try::numeric / total_correct * 100, 1)
           else 0 end as first_try_rate
       from game_sessions
       where profile_id = p_profile_id
         and ended_at is not null
         and started_at >= now() - (p_days || ' days')::interval
       order by started_at
     ) s),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- get_card_accuracy_report — per-card stats with labels
-- ============================================================

create or replace function public.get_card_accuracy_report(
  p_profile_id uuid,
  p_limit      int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         se.card_id,
         c.label                                                                      as card_label,
         d.name                                                                       as dataset_name,
         count(se.id)::int                                                            as total_shown,
         sum(case when se.event_type = 'correct'   then 1 else 0 end)::int           as correct,
         sum(case when se.event_type = 'incorrect' then 1 else 0 end)::int           as incorrect,
         round(
           sum(case when se.event_type = 'correct' then 1 else 0 end)::numeric /
           nullif(count(se.id), 0) * 100, 1
         )                                                                            as accuracy,
         round(avg(case when se.response_time_ms > 0 then se.response_time_ms end))::int as avg_response_ms,
         round(avg(case when se.event_type = 'correct'   and se.response_time_ms > 0 then se.response_time_ms end))::int as avg_correct_ms,
         round(avg(case when se.event_type = 'incorrect' and se.response_time_ms > 0 then se.response_time_ms end))::int as avg_incorrect_ms
       from session_events se
       join game_sessions  gs on gs.id        = se.session_id
       left join cards      c  on c.id         = se.card_id
       left join datasets   d  on d.id         = c.dataset_id
       where gs.profile_id       = p_profile_id
         and se.event_type in ('correct', 'incorrect')
         and se.card_id is not null
       group by se.card_id, c.label, d.name
       order by accuracy asc
       limit p_limit
     ) d),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- get_settings_breakdown — stats grouped by array size + mode
-- ============================================================

create or replace function public.get_settings_breakdown(
  p_profile_id uuid,
  p_days       int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return json_build_object(
    'byArraySize', coalesce(
      (select json_agg(row_to_json(s) order by s.num_pairs)
       from (
         select
           num_pairs,
           count(*)::int                                                       as sessions,
           round(avg(
             case when (total_correct + total_incorrect) > 0
               then total_correct::numeric / (total_correct + total_incorrect) * 100
             end
           ), 1)                                                               as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                           as avg_correct_ms,
           round(avg(longest_streak), 1)                                      as avg_streak
         from game_sessions
         where profile_id = p_profile_id
           and ended_at is not null
           and started_at >= now() - (p_days || ' days')::interval
         group by num_pairs
         order by num_pairs
       ) s),
      '[]'::json
    ),
    'byMessyMode', coalesce(
      (select json_agg(row_to_json(s))
       from (
         select
           messy,
           count(*)::int                                                       as sessions,
           round(avg(
             case when (total_correct + total_incorrect) > 0
               then total_correct::numeric / (total_correct + total_incorrect) * 100
             end
           ), 1)                                                               as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                           as avg_correct_ms,
           round(avg(longest_streak), 1)                                      as avg_streak
         from game_sessions
         where profile_id = p_profile_id
           and ended_at is not null
           and started_at >= now() - (p_days || ' days')::interval
         group by messy
       ) s),
      '[]'::json
    )
  );
end;
$$;
