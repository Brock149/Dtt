-- Reports can be split by the preset that was actually played, and by
-- array size inside that preset. Each new session stores the preset.
-- Older sessions are attached only when one preset matches their settings.
-- Run in the Supabase SQL editor after 017_preset_role_follows_account.sql.

alter table public.game_sessions
  add column if not exists preset_id   uuid references public.profile_presets(id) on delete set null,
  add column if not exists preset_name text;

create index if not exists idx_sessions_preset on public.game_sessions(profile_id, preset_id);

-- Attach an old session to a preset only when exactly one preset has the
-- same array size, mode, messy, shuffle, and photo set.
update public.game_sessions gs
set
  preset_id   = matched.preset_id,
  preset_name = matched.preset_name
from (
  select gs2.id as session_id, pp.id as preset_id, pp.name as preset_name
  from public.game_sessions gs2
  join public.profile_presets pp
    on pp.profile_id = gs2.profile_id
   and coalesce(pp.config->>'num_pairs', '') ~ '^[0-9]+$'
   and (pp.config->>'num_pairs')::int = gs2.num_pairs
   and coalesce(pp.config->>'game_mode', 'standard') = gs2.game_mode
   and coalesce((pp.config->>'messy')::boolean, false) = gs2.messy
   and coalesce((pp.config->>'shuffle')::boolean, false) = gs2.shuffle_mode
   and coalesce(nullif(pp.config->>'dataset_id', 'null'), '') = coalesce(gs2.dataset_id::text, '')
  where gs2.preset_id is null
    and (
      select count(*)
      from public.profile_presets pp2
      where pp2.profile_id = gs2.profile_id
        and coalesce(pp2.config->>'num_pairs', '') ~ '^[0-9]+$'
        and (pp2.config->>'num_pairs')::int = gs2.num_pairs
        and coalesce(pp2.config->>'game_mode', 'standard') = gs2.game_mode
        and coalesce((pp2.config->>'messy')::boolean, false) = gs2.messy
        and coalesce((pp2.config->>'shuffle')::boolean, false) = gs2.shuffle_mode
        and coalesce(nullif(pp2.config->>'dataset_id', 'null'), '') = coalesce(gs2.dataset_id::text, '')
    ) = 1
) matched
where gs.id = matched.session_id;

create or replace function public.create_game_session(
  p_profile_id          uuid,
  p_dataset_id          uuid    default null,
  p_game_mode           text    default 'standard',
  p_num_pairs           int     default 2,
  p_messy               boolean default false,
  p_messy_tilt          boolean default false,
  p_messy_sideways      boolean default false,
  p_shuffle_mode        boolean default false,
  p_fade_percentage     int     default 50,
  p_preset_id           uuid    default null,
  p_preset_name         text    default null
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_session game_sessions%rowtype;
  v_name    text;
begin
  v_name := nullif(trim(coalesce(p_preset_name, '')), '');
  if p_preset_id is not null and v_name is null then
    select name into v_name from public.profile_presets where id = p_preset_id;
  end if;

  insert into game_sessions (
    profile_id, dataset_id, game_mode, num_pairs,
    messy, messy_tilt, messy_sideways, shuffle_mode,
    fade_percentage, effective_deck_size,
    preset_id, preset_name
  )
  values (
    p_profile_id, p_dataset_id, p_game_mode, p_num_pairs,
    p_messy, p_messy_tilt, p_messy_sideways, p_shuffle_mode,
    p_fade_percentage, p_num_pairs,
    p_preset_id, v_name
  )
  returning * into v_session;

  return row_to_json(v_session);
end;
$$;

create or replace function public.get_client_report_summary(
  p_profile_id uuid,
  p_days       int default 30,
  p_preset_id  uuid default null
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
    and started_at >= now() - (p_days || ' days')::interval
    and (p_preset_id is null or preset_id = p_preset_id);

  return json_build_object(
    'sessions',               v_sessions,
    'totalCardsPlayed',       v_total_correct,
    'correctFirstTry',        v_correct_first_try,
    'incorrectTrials',        v_total_correct - v_correct_first_try,
    'totalIncorrectPresses',  v_total_incorrect,
    'accuracy',               case when v_total_correct > 0
                                then round(v_correct_first_try::numeric / v_total_correct * 100, 1)
                                else 0 end,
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

create or replace function public.get_session_series(
  p_profile_id uuid,
  p_days       int default 30,
  p_preset_id  uuid default null
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s) order by s.started_at)
     from (
       select
         id, started_at, game_mode, num_pairs, messy, shuffle_mode,
         preset_id, preset_name,
         total_correct, total_incorrect, correct_first_try, longest_streak,
         duration_seconds, avg_response_correct_ms, avg_response_incorrect_ms,
         case when total_correct > 0
           then round(correct_first_try::numeric / total_correct * 100, 1)
           else 0 end as accuracy,
         case when total_correct > 0
           then round((total_correct - correct_first_try)::numeric / total_correct * 100, 1)
           else 0 end as error_rate
       from game_sessions
       where profile_id = p_profile_id
         and started_at >= now() - (p_days || ' days')::interval
         and (p_preset_id is null or preset_id = p_preset_id)
       order by started_at
     ) s),
    '[]'::json
  );
end;
$$;

create or replace function public.get_settings_breakdown(
  p_profile_id uuid,
  p_days       int default 30,
  p_preset_id  uuid default null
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
           count(*)::int as sessions,
           round(avg(
             case when total_correct > 0
               then correct_first_try::numeric / total_correct * 100
             end
           ), 1) as avg_accuracy,
           round(avg(avg_response_correct_ms))::int as avg_correct_ms,
           round(avg(longest_streak), 1) as avg_streak
         from game_sessions
         where profile_id = p_profile_id
           and started_at >= now() - (p_days || ' days')::interval
           and (p_preset_id is null or preset_id = p_preset_id)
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
           count(*)::int as sessions,
           round(avg(
             case when total_correct > 0
               then correct_first_try::numeric / total_correct * 100
             end
           ), 1) as avg_accuracy,
           round(avg(avg_response_correct_ms))::int as avg_correct_ms,
           round(avg(longest_streak), 1) as avg_streak
         from game_sessions
         where profile_id = p_profile_id
           and started_at >= now() - (p_days || ' days')::interval
           and (p_preset_id is null or preset_id = p_preset_id)
         group by messy
       ) s),
      '[]'::json
    )
  );
end;
$$;

create or replace function public.get_card_accuracy_report(
  p_profile_id uuid,
  p_limit      int default 200,
  p_days       int default null,
  p_preset_id  uuid default null
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         coalesce(se.card_key, se.card_id::text) as card_id,
         coalesce(c.label, se.card_label, se.card_key) as card_label,
         coalesce(d.name, 'Built-in Theme') as dataset_name,
         count(case when se.event_type in ('correct', 'correct_after_error') then 1 end)::int as total_shown,
         count(case when se.event_type = 'correct' then 1 end)::int as correct,
         count(case when se.event_type = 'correct_after_error' then 1 end)::int as incorrect,
         round(
           count(case when se.event_type = 'correct' then 1 end)::numeric /
           nullif(count(case when se.event_type in ('correct', 'correct_after_error') then 1 end), 0) * 100,
           1
         ) as accuracy,
         round(avg(case when se.response_time_ms > 0 then se.response_time_ms end))::int as avg_response_ms,
         round(avg(case when se.event_type in ('correct', 'correct_after_error')
                         and se.response_time_ms > 0 then se.response_time_ms end))::int as avg_correct_ms,
         round(avg(case when se.event_type = 'incorrect'
                         and se.response_time_ms > 0 then se.response_time_ms end))::int as avg_incorrect_ms
       from session_events se
       join game_sessions gs on gs.id = se.session_id
       left join cards c on c.id = se.card_id
       left join datasets d on d.id = c.dataset_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect', 'correct_after_error')
         and coalesce(se.card_key, se.card_id::text) is not null
         and (p_days is null or gs.started_at >= now() - (p_days || ' days')::interval)
         and (p_preset_id is null or gs.preset_id = p_preset_id)
       group by
         coalesce(se.card_key, se.card_id::text),
         coalesce(c.label, se.card_label, se.card_key),
         coalesce(d.name, 'Built-in Theme')
       order by accuracy asc
       limit p_limit
     ) d),
    '[]'::json
  );
end;
$$;
