-- Close sessions that never got finalize_game_session (ended_at / duration null)
-- while live update_session_progress had already written totals.
-- Also expose ended_at + last-event fallback duration on the session series.
-- Run in Supabase SQL Editor when nobody is mid-play. Do not apply without Brock's OK.

-- 1) Retroactively close open rows using last event time (keep existing totals).
update public.game_sessions gs
set
  ended_at = coalesce(
    (
      select to_timestamp(max(se.timestamp_ms) / 1000.0)
      from public.session_events se
      where se.session_id = gs.id
        and se.timestamp_ms is not null
        and se.timestamp_ms > 0
    ),
    gs.started_at
  ),
  duration_seconds = coalesce(
    (
      select extract(epoch from (
        to_timestamp(max(se.timestamp_ms) / 1000.0) - gs.started_at
      ))::int
      from public.session_events se
      where se.session_id = gs.id
        and se.timestamp_ms is not null
        and se.timestamp_ms > 0
    ),
    0
  )
where gs.ended_at is null
  -- Only close sessions idle for 2+ minutes (no recent events; or never had events
  -- and started 2+ minutes ago). Active play is left alone.
  and (
    (
      not exists (
        select 1 from public.session_events se
        where se.session_id = gs.id
          and se.timestamp_ms is not null
          and se.timestamp_ms > 0
      )
      and gs.started_at < now() - interval '2 minutes'
    )
    or (
      select to_timestamp(max(se.timestamp_ms) / 1000.0)
      from public.session_events se
      where se.session_id = gs.id
        and se.timestamp_ms is not null
        and se.timestamp_ms > 0
    ) < now() - interval '2 minutes'
  );

-- 2) Report series: include ended_at + fallback estimate for any still-open rows.
create or replace function public.get_session_series(
  p_profile_id uuid,
  p_days       int  default 30,
  p_preset_id  uuid default null
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s) order by s.started_at)
     from (
       select
         gs.id,
         gs.started_at,
         gs.ended_at,
         gs.game_mode,
         gs.num_pairs,
         gs.messy,
         gs.shuffle_mode,
         gs.preset_id,
         gs.preset_name,
         gs.total_correct,
         gs.total_incorrect,
         gs.correct_first_try,
         gs.longest_streak,
         gs.duration_seconds,
         (
           select extract(epoch from (
             to_timestamp(max(se.timestamp_ms) / 1000.0) - gs.started_at
           ))::int
           from public.session_events se
           where se.session_id = gs.id
             and se.timestamp_ms is not null
             and se.timestamp_ms > 0
         ) as fallback_duration_seconds,
         gs.avg_response_correct_ms,
         gs.avg_response_incorrect_ms,
         case when gs.total_correct > 0
           then round(gs.correct_first_try::numeric / gs.total_correct * 100, 1)
           else 0 end as accuracy,
         case when gs.total_correct > 0
           then round((gs.total_correct - gs.correct_first_try)::numeric / gs.total_correct * 100, 1)
           else 0 end as error_rate
       from public.game_sessions gs
       where gs.profile_id = p_profile_id
         and gs.started_at >= now() - (p_days || ' days')::interval
         and (p_preset_id is null or gs.preset_id = p_preset_id)
       order by gs.started_at
     ) s),
    '[]'::json
  );
end;
$$;

-- Verify after apply:
-- select id, started_at, ended_at, duration_seconds, total_correct
-- from game_sessions where ended_at is null order by started_at desc limit 20;
