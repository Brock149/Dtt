-- DTT Match: RPC Functions
-- These are SECURITY DEFINER functions that bypass RLS.
-- Run this in the Supabase SQL Editor after 001_initial_schema.sql.

-- ============================================================
-- PROFILES
-- ============================================================

create or replace function public.ensure_profile(
  p_name text default 'Player',
  p_role text default 'patient'
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile profiles%rowtype;
begin
  select * into v_profile from profiles where user_id = v_user_id limit 1;

  if found then
    return row_to_json(v_profile);
  end if;

  insert into profiles (user_id, name, role)
  values (v_user_id, p_name, p_role)
  returning * into v_profile;

  return row_to_json(v_profile);
end;
$$;

create or replace function public.get_my_profiles()
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(p) from profiles p where p.user_id = auth.uid()),
    '[]'::json
  );
end;
$$;

create or replace function public.create_profile(
  p_name text,
  p_role text default 'patient'
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_profile profiles%rowtype;
begin
  insert into profiles (user_id, name, role)
  values (auth.uid(), p_name, p_role)
  returning * into v_profile;

  return row_to_json(v_profile);
end;
$$;

create or replace function public.delete_profile(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from profiles where id = p_id and user_id = auth.uid();
end;
$$;

-- ============================================================
-- DATASETS
-- ============================================================

create or replace function public.create_dataset(
  p_name text,
  p_profile_id uuid
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_dataset datasets%rowtype;
begin
  -- Verify the profile belongs to this user
  if not exists (select 1 from profiles where id = p_profile_id and user_id = auth.uid()) then
    raise exception 'Profile not found';
  end if;

  insert into datasets (owner_id, name)
  values (p_profile_id, p_name)
  returning * into v_dataset;

  return row_to_json(v_dataset);
end;
$$;

create or replace function public.get_my_datasets(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d))
     from (
       select ds.*, count(c.id)::int as card_count
       from datasets ds
       left join cards c on c.dataset_id = ds.id
       where ds.owner_id = p_profile_id
       group by ds.id
       order by ds.created_at
     ) d),
    '[]'::json
  );
end;
$$;

create or replace function public.delete_dataset(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from datasets
  where id = p_id
    and owner_id in (select id from profiles where user_id = auth.uid());
end;
$$;

-- ============================================================
-- CARDS
-- ============================================================

create or replace function public.create_card(
  p_dataset_id uuid,
  p_label text default '',
  p_image_path text default null,
  p_emoji text default null,
  p_sort_order int default 0
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_card cards%rowtype;
begin
  insert into cards (dataset_id, label, image_path, emoji, sort_order)
  values (p_dataset_id, p_label, p_image_path, p_emoji, p_sort_order)
  returning * into v_card;

  return row_to_json(v_card);
end;
$$;

create or replace function public.update_card_label(p_id uuid, p_label text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update cards set label = p_label where id = p_id;
end;
$$;

create or replace function public.update_card_image(p_id uuid, p_image_path text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update cards set image_path = p_image_path where id = p_id;
end;
$$;

create or replace function public.delete_card(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from cards where id = p_id;
end;
$$;

create or replace function public.get_dataset_cards(p_dataset_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(c order by c.sort_order)
     from cards c
     where c.dataset_id = p_dataset_id),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- GAME SESSIONS & EVENTS
-- ============================================================

create or replace function public.create_game_session(
  p_profile_id uuid,
  p_dataset_id uuid default null,
  p_game_mode text default 'standard',
  p_num_pairs int default 2,
  p_messy boolean default false,
  p_fade_percentage int default 50
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_session game_sessions%rowtype;
begin
  insert into game_sessions (profile_id, dataset_id, game_mode, num_pairs, messy, fade_percentage, effective_deck_size)
  values (p_profile_id, p_dataset_id, p_game_mode, p_num_pairs, p_messy, p_fade_percentage, p_num_pairs)
  returning * into v_session;

  return row_to_json(v_session);
end;
$$;

create or replace function public.finalize_game_session(
  p_session_id uuid,
  p_total_correct int,
  p_total_incorrect int,
  p_correct_first_try int,
  p_longest_streak int,
  p_effective_deck_size int
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update game_sessions set
    ended_at = now(),
    total_correct = p_total_correct,
    total_incorrect = p_total_incorrect,
    correct_first_try = p_correct_first_try,
    longest_streak = p_longest_streak,
    effective_deck_size = p_effective_deck_size
  where id = p_session_id;
end;
$$;

create or replace function public.record_session_event(
  p_session_id uuid,
  p_event_type text,
  p_card_id text default null,
  p_response_time_ms int default null,
  p_streak_count int default 0,
  p_timestamp_ms bigint default 0
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into session_events (session_id, event_type, card_id, response_time_ms, streak_count, timestamp_ms)
  values (
    p_session_id, p_event_type,
    case when p_card_id ~ '^[0-9a-f]{8}-' then p_card_id::uuid else null end,
    p_response_time_ms, p_streak_count, p_timestamp_ms
  );
end;
$$;

-- ============================================================
-- CLINIC
-- ============================================================

create or replace function public.create_clinic(p_name text)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic clinics%rowtype;
  v_code text;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  v_code := '';
  for i in 1..6 loop
    v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
  end loop;

  insert into clinics (name, code, owner_id)
  values (p_name, v_code, auth.uid())
  returning * into v_clinic;

  return row_to_json(v_clinic);
end;
$$;

create or replace function public.join_clinic(p_code text, p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic clinics%rowtype;
begin
  select * into v_clinic from clinics where code = upper(p_code);
  if not found then
    raise exception 'Clinic not found';
  end if;

  update profiles set clinic_id = v_clinic.id
  where id = p_profile_id and user_id = auth.uid();

  return row_to_json(v_clinic);
end;
$$;

create or replace function public.get_my_clinic()
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic json;
begin
  select row_to_json(c) into v_clinic
  from clinics c
  where c.owner_id = auth.uid()
  limit 1;

  if v_clinic is null then
    select row_to_json(c) into v_clinic
    from clinics c
    where c.id in (select clinic_id from profiles where user_id = auth.uid() and clinic_id is not null)
    limit 1;
  end if;

  return v_clinic;
end;
$$;

-- ============================================================
-- REPORTING
-- ============================================================

create or replace function public.get_overall_stats(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_sessions int;
  v_total int;
  v_correct int;
  v_incorrect int;
  v_avg_response float;
  v_avg_streak float;
begin
  select count(*) into v_sessions
  from game_sessions
  where profile_id = p_profile_id and ended_at is not null;

  select
    count(*),
    coalesce(sum(case when se.event_type = 'correct' then 1 else 0 end), 0),
    coalesce(sum(case when se.event_type = 'incorrect' then 1 else 0 end), 0),
    coalesce(avg(case when se.response_time_ms > 0 then se.response_time_ms end), 0)
  into v_total, v_correct, v_incorrect, v_avg_response
  from session_events se
  join game_sessions gs on gs.id = se.session_id
  where gs.profile_id = p_profile_id and se.event_type in ('correct', 'incorrect');

  select coalesce(avg(longest_streak), 0) into v_avg_streak
  from game_sessions
  where profile_id = p_profile_id and ended_at is not null;

  return json_build_object(
    'totalSessions', v_sessions,
    'totalCorrect', v_correct,
    'totalIncorrect', v_incorrect,
    'avgAccuracy', case when v_total > 0 then round((v_correct::float / v_total * 100)::numeric) else 0 end,
    'avgResponseMs', round(v_avg_response::numeric),
    'avgStreak', round(v_avg_streak::numeric, 1)
  );
end;
$$;

create or replace function public.get_daily_accuracy(p_profile_id uuid, p_days int default 30)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.date)
     from (
       select
         date(gs.started_at) as date,
         count(se.id)::int as total,
         sum(case when se.event_type = 'correct' then 1 else 0 end)::int as correct,
         round(cast(sum(case when se.event_type = 'correct' then 1 else 0 end) as float) / nullif(count(se.id), 0) * 100, 1) as accuracy
       from session_events se
       join game_sessions gs on gs.id = se.session_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect')
         and gs.started_at >= now() - (p_days || ' days')::interval
       group by date(gs.started_at)
       order by date(gs.started_at)
     ) d),
    '[]'::json
  );
end;
$$;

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
         count(se.id)::int as total,
         sum(case when se.event_type = 'correct' then 1 else 0 end)::int as correct,
         sum(case when se.event_type = 'incorrect' then 1 else 0 end)::int as incorrect,
         round(cast(sum(case when se.event_type = 'correct' then 1 else 0 end) as float) / nullif(count(se.id), 0) * 100, 1) as accuracy,
         round(avg(se.response_time_ms)::numeric) as avg_response_ms
       from session_events se
       join game_sessions gs on gs.id = se.session_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect')
         and se.card_id is not null
       group by se.card_id
     ) d),
    '[]'::json
  );
end;
$$;

create or replace function public.get_session_history(p_profile_id uuid, p_limit int default 50)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s))
     from (
       select id, started_at, ended_at, game_mode, num_pairs, messy,
              fade_percentage, total_correct, total_incorrect,
              correct_first_try, longest_streak, effective_deck_size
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
-- PROFILE SETTINGS
-- ============================================================

create or replace function public.get_profile_settings(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(s))
     from (
       select key, value, locked_by_clinic
       from profile_settings
       where profile_id = p_profile_id
     ) s),
    '[]'::json
  );
end;
$$;

create or replace function public.upsert_profile_setting(
  p_profile_id uuid,
  p_key text,
  p_value jsonb
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, p_key, p_value, false)
  on conflict (profile_id, key)
  do update set value = excluded.value
  where profile_settings.locked_by_clinic = false;
end;
$$;
