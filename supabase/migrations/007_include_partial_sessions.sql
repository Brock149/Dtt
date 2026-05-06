-- Migration 007: Include partial sessions in all reports
-- Previously, get_session_history and get_client_report_summary filtered to
-- ended_at IS NOT NULL, which excluded sessions the player quit early.
-- Now all sessions are finalized on game-screen unmount, so we remove that
-- filter and count every session (including partial ones with whatever data
-- was collected before the player left).
-- Run in Supabase SQL Editor after 006_reporting_data.sql.

-- ============================================================
-- get_session_history — include sessions that have no ended_at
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
       where profile_id = p_profile_id
       order by started_at desc
       limit p_limit
     ) s),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- get_client_report_summary — count all sessions
-- ============================================================

create or replace function public.get_client_report_summary(
  p_profile_id uuid,
  p_days       int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_sessions            int;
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
  v_total_trials        int;
begin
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
    coalesce(sum(case when messy         then 1 else 0 end), 0),
    coalesce(sum(case when shuffle_mode  then 1 else 0 end), 0)
  into
    v_sessions, v_total_correct, v_total_incorrect, v_correct_first_try,
    v_best_streak, v_avg_streak, v_avg_correct_ms, v_avg_incorrect_ms,
    v_avg_duration_sec, v_messy_sessions, v_shuffle_sessions
  from game_sessions
  where profile_id = p_profile_id
    and started_at >= now() - (p_days || ' days')::interval;

  v_total_trials := v_total_correct + v_total_incorrect;

  return json_build_object(
    'sessions',               v_sessions,
    'totalCorrect',           v_total_correct,
    'totalIncorrect',         v_total_incorrect,
    'totalTrials',            v_total_trials,
    'correctFirstTry',        v_correct_first_try,
    'avgAccuracy',            case when v_total_trials > 0
                                then round(v_total_correct::numeric / v_total_trials * 100, 1)
                                else 0 end,
    'firstTryRate',           case when v_total_correct > 0
                                then round(v_correct_first_try::numeric / v_total_correct * 100, 1)
                                else 0 end,
    'errorCorrectionRate',    case when v_total_correct > 0
                                then round((v_total_correct - v_correct_first_try)::numeric / v_total_correct * 100, 1)
                                else 0 end,
    'bestStreak',             v_best_streak,
    'avgStreak',              round(v_avg_streak, 1),
    'avgCorrectResponseMs',   round(v_avg_correct_ms)::int,
    'avgIncorrectResponseMs', round(v_avg_incorrect_ms)::int,
    'avgSessionDurationSec',  round(v_avg_duration_sec)::int,
    'messySessions',          v_messy_sessions,
    'shuffleSessions',        v_shuffle_sessions,
    'days',                   p_days
  );
end;
$$;

-- ============================================================
-- get_session_series — include all sessions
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
         id, started_at, game_mode, num_pairs, messy, shuffle_mode,
         total_correct, total_incorrect, correct_first_try, longest_streak,
         duration_seconds, avg_response_correct_ms, avg_response_incorrect_ms,
         case when (total_correct + total_incorrect) > 0
           then round(total_correct::numeric / (total_correct + total_incorrect) * 100, 1)
           else 0 end as accuracy,
         case when total_correct > 0
           then round(correct_first_try::numeric / total_correct * 100, 1)
           else 0 end as first_try_rate
       from game_sessions
       where profile_id = p_profile_id
         and started_at >= now() - (p_days || ' days')::interval
       order by started_at
     ) s),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- get_settings_breakdown — include all sessions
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
           count(*)::int                                                        as sessions,
           round(avg(
             case when (total_correct + total_incorrect) > 0
               then total_correct::numeric / (total_correct + total_incorrect) * 100
             end
           ), 1)                                                                as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                            as avg_correct_ms,
           round(avg(longest_streak), 1)                                       as avg_streak
         from game_sessions
         where profile_id = p_profile_id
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
           count(*)::int                                                        as sessions,
           round(avg(
             case when (total_correct + total_incorrect) > 0
               then total_correct::numeric / (total_correct + total_incorrect) * 100
             end
           ), 1)                                                                as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                            as avg_correct_ms,
           round(avg(longest_streak), 1)                                       as avg_streak
         from game_sessions
         where profile_id = p_profile_id
           and started_at >= now() - (p_days || ' days')::interval
         group by messy
       ) s),
      '[]'::json
    )
  );
end;
$$;
