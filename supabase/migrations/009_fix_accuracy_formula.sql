-- Migration 009: Fix accuracy formula to match ABA DTT scoring
--
-- Old (wrong): accuracy = total_correct / (total_correct + total_incorrect)
--   This counts forced-correct retries as correct, inflating the number.
--
-- New (correct): accuracy = correct_first_try / total_correct
--   total_correct = total cards played (every card is eventually matched).
--   A trial is only "correct" if the child got it on the FIRST press.
--   A trial is "incorrect" if they needed any retry, even if forced to 1 choice.
--   This is standard ABA discrete trial scoring.
--
-- Run in Supabase SQL Editor after 008_retroactive_session_fix.sql.

-- ============================================================
-- get_client_report_summary — fix accuracy formula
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
    coalesce(sum(case when messy        then 1 else 0 end), 0),
    coalesce(sum(case when shuffle_mode then 1 else 0 end), 0)
  into
    v_sessions, v_total_correct, v_total_incorrect, v_correct_first_try,
    v_best_streak, v_avg_streak, v_avg_correct_ms, v_avg_incorrect_ms,
    v_avg_duration_sec, v_messy_sessions, v_shuffle_sessions
  from game_sessions
  where profile_id = p_profile_id
    and started_at >= now() - (p_days || ' days')::interval;

  return json_build_object(
    'sessions',               v_sessions,
    -- total_correct = total cards played (every card eventually matched)
    'totalCardsPlayed',       v_total_correct,
    'correctFirstTry',        v_correct_first_try,
    -- incorrect = cards where a retry was needed (total_correct - correct_first_try)
    'incorrectTrials',        v_total_correct - v_correct_first_try,
    -- raw incorrect presses (total button presses on wrong cards)
    'totalIncorrectPresses',  v_total_incorrect,
    -- THE main accuracy metric: first-try correct / total cards played
    'accuracy',               case when v_total_correct > 0
                                then round(v_correct_first_try::numeric / v_total_correct * 100, 1)
                                else 0 end,
    -- error rate: % of cards that needed a second attempt
    'errorRate',              case when v_total_correct > 0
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
-- get_session_series — fix per-session accuracy formula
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
         -- accuracy = first-try correct / total cards played
         case when total_correct > 0
           then round(correct_first_try::numeric / total_correct * 100, 1)
           else 0 end as accuracy,
         -- error rate = cards needing retry / total cards
         case when total_correct > 0
           then round((total_correct - correct_first_try)::numeric / total_correct * 100, 1)
           else 0 end as error_rate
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
-- get_settings_breakdown — fix accuracy formula in both breakdowns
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
           count(*)::int                                                          as sessions,
           round(avg(
             case when total_correct > 0
               then correct_first_try::numeric / total_correct * 100
             end
           ), 1)                                                                  as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                              as avg_correct_ms,
           round(avg(longest_streak), 1)                                         as avg_streak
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
           count(*)::int                                                          as sessions,
           round(avg(
             case when total_correct > 0
               then correct_first_try::numeric / total_correct * 100
             end
           ), 1)                                                                  as avg_accuracy,
           round(avg(avg_response_correct_ms))::int                              as avg_correct_ms,
           round(avg(longest_streak), 1)                                         as avg_streak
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
