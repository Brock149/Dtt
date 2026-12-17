-- Migration 023: Parent share scopes + ownership transfer + leave cascade
--
-- Brock decisions (2026-12-17):
--   1) Parent controls what each org may see (all / only that org's presets / nothing).
--   2) Prefer per-staff accounts. Parent owns the child when the parent has an account;
--      clinic owns only until the parent signs up and claims; implement transfer/claim.
--
-- Also: leave organization clears clinic_id on the adult AND their patients (mirrors join).
--
-- Apply in Supabase SQL Editor (or db push) on the live DTT project after 022.
-- Correct project: Brock149's Project — ref ezuqimfzgrcmyphngezn
--   (NOT SecondDatabase / trcackummmixzocenxvm — that DB has no DTT tables.)
-- Kids/clients live in public.profiles with role = 'patient' (there is no
-- public.patients or public.clients table).
-- Safe to re-run: create-or-replace / if-not-exists / on conflict throughout.

-- ============================================================
-- 0. Preflight: wrong Supabase project fails fast with a clear message
-- ============================================================
do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception
      'Migration 023 stopped: public.profiles is missing. You are on the wrong Supabase project. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn), not SecondDatabase. DTT kids/clients are rows in public.profiles (role = patient).';
  end if;
  if to_regclass('public.clinics') is null then
    raise exception
      'Migration 023 stopped: public.clinics is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
end;
$$;

-- ============================================================
-- 1. Share table: what one org may see for one child
-- ============================================================
create table if not exists public.patient_org_shares (
  patient_id  uuid not null references public.profiles(id) on delete cascade,
  clinic_id   uuid not null references public.clinics(id) on delete cascade,
  share_scope text not null default 'all'
                check (share_scope in ('all', 'org_only', 'none')),
  updated_at  timestamptz not null default now(),
  primary key (patient_id, clinic_id)
);

create index if not exists idx_patient_org_shares_clinic
  on public.patient_org_shares(clinic_id);

alter table public.patient_org_shares enable row level security;

drop policy if exists "Handlers manage patient shares" on public.patient_org_shares;
create policy "Handlers manage patient shares"
  on public.patient_org_shares for all
  using (
    patient_id in (
      select id from public.profiles
      where handler_id in (select id from public.profiles where user_id = auth.uid())
         or user_id = auth.uid()
    )
  )
  with check (
    patient_id in (
      select id from public.profiles
      where handler_id in (select id from public.profiles where user_id = auth.uid())
         or user_id = auth.uid()
    )
  );

drop policy if exists "Org members read patient shares" on public.patient_org_shares;
create policy "Org members read patient shares"
  on public.patient_org_shares for select
  using (
    clinic_id in (
      select clinic_id from public.profiles
      where user_id = auth.uid() and clinic_id is not null
    )
  );

-- ============================================================
-- 2. Helpers
-- ============================================================

-- True when the signed-in user owns or handles this patient row.
create or replace function public.caller_is_patient_owner(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_patient_id
      and (
        p.user_id = auth.uid()
        or p.handler_id in (
          select id from public.profiles where user_id = auth.uid()
        )
      )
  );
$$;

-- Effective share scope for the caller's current org toward this patient.
-- Owners always get 'all'. Missing row defaults to 'all' (today's behavior).
create or replace function public.caller_share_scope_for_patient(p_patient_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clinic_id uuid;
  v_scope text;
begin
  if public.caller_is_patient_owner(p_patient_id) then
    return 'all';
  end if;

  select clinic_id into v_clinic_id
  from public.profiles
  where user_id = auth.uid()
    and clinic_id is not null
  limit 1;

  if v_clinic_id is null then
    return 'none';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_patient_id and clinic_id = v_clinic_id
  ) then
    return 'none';
  end if;

  select share_scope into v_scope
  from public.patient_org_shares
  where patient_id = p_patient_id
    and clinic_id = v_clinic_id;

  return coalesce(v_scope, 'all');
end;
$$;

-- Whether a specific play session is visible to the caller under share rules.
create or replace function public.caller_can_see_patient_session(
  p_patient_id uuid,
  p_preset_id  uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_scope text;
  v_role  text;
begin
  v_scope := public.caller_share_scope_for_patient(p_patient_id);

  if v_scope = 'all' then
    return true;
  end if;

  if v_scope = 'none' then
    return false;
  end if;

  -- org_only: only sessions played on a clinic-authored preset
  if p_preset_id is null then
    return false;
  end if;

  select created_by_role into v_role
  from public.profile_presets
  where id = p_preset_id;

  return v_role = 'clinic';
end;
$$;

create or replace function public.ensure_patient_org_share(
  p_patient_id uuid,
  p_clinic_id  uuid,
  p_scope      text default 'all'
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_clinic_id is null or p_patient_id is null then
    return;
  end if;

  insert into public.patient_org_shares (patient_id, clinic_id, share_scope, updated_at)
  values (p_patient_id, p_clinic_id, coalesce(p_scope, 'all'), now())
  on conflict (patient_id, clinic_id) do nothing;
end;
$$;

-- ============================================================
-- 3. Parent: read / set share for a child + org
-- ============================================================
create or replace function public.get_patient_org_shares(p_patient_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.caller_is_patient_owner(p_patient_id)
     and not exists (
       select 1 from public.profiles p
       where p.id = p_patient_id
         and p.clinic_id in (
           select clinic_id from public.profiles
           where user_id = auth.uid() and clinic_id is not null
         )
     )
  then
    raise exception 'Access denied';
  end if;

  return coalesce(
    (
      select json_agg(row_to_json(r) order by r.clinic_name)
      from (
        select
          s.patient_id,
          s.clinic_id,
          s.share_scope,
          s.updated_at,
          c.name as clinic_name,
          c.code as clinic_code
        from public.patient_org_shares s
        join public.clinics c on c.id = s.clinic_id
        where s.patient_id = p_patient_id
      ) r
    ),
    '[]'::json
  );
end;
$$;

create or replace function public.set_patient_org_share(
  p_patient_id uuid,
  p_clinic_id  uuid,
  p_scope      text
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.patient_org_shares%rowtype;
begin
  if p_scope not in ('all', 'org_only', 'none') then
    raise exception 'Invalid share setting';
  end if;

  -- Only the parent/handler who owns the child may change sharing
  if not exists (
    select 1 from public.profiles
    where id = p_patient_id
      and handler_id in (select id from public.profiles where user_id = auth.uid())
  ) then
    raise exception 'Only the parent who owns this child can change sharing';
  end if;

  insert into public.patient_org_shares (patient_id, clinic_id, share_scope, updated_at)
  values (p_patient_id, p_clinic_id, p_scope, now())
  on conflict (patient_id, clinic_id) do update
    set share_scope = excluded.share_scope,
        updated_at  = now()
  returning * into v_row;

  return row_to_json(v_row);
end;
$$;

-- ============================================================
-- 4. Claim / transfer ownership to parent (or any new handler)
-- ============================================================
-- Parent in the same org claims a clinic-created child.
create or replace function public.claim_patient_ownership(p_patient_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient public.profiles%rowtype;
  v_caller  public.profiles%rowtype;
begin
  select * into v_caller
  from public.profiles
  where user_id = auth.uid()
    and role in ('parent', 'therapist')
  order by created_at
  limit 1;

  if not found then
    raise exception 'No parent or therapist profile on this account';
  end if;

  select * into v_patient
  from public.profiles
  where id = p_patient_id and role = 'patient';

  if not found then
    raise exception 'Child not found';
  end if;

  if v_patient.handler_id = v_caller.id then
    return row_to_json(v_patient); -- already yours
  end if;

  -- Must share an org with the child (clinic-first path), unless already handler
  if v_patient.clinic_id is null
     or v_caller.clinic_id is null
     or v_patient.clinic_id <> v_caller.clinic_id
  then
    raise exception 'Join the same organization as this child before taking ownership';
  end if;

  -- Prefer parent accounts for durable ownership (Brock)
  if v_caller.role <> 'parent' then
    raise exception 'Sign in as a Parent / Guardian account to take ownership of this child';
  end if;

  update public.profiles
  set
    handler_id = v_caller.id,
    user_id    = v_caller.user_id,
    updated_at = now()
  where id = p_patient_id
  returning * into v_patient;

  perform public.ensure_patient_org_share(v_patient.id, v_patient.clinic_id, 'all');

  return row_to_json(v_patient);
end;
$$;

-- Explicit transfer: current handler hands the child to another handler profile
-- (same auth user or another adult you choose by profile id).
create or replace function public.transfer_patient_ownership(
  p_patient_id      uuid,
  p_new_handler_id  uuid
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient     public.profiles%rowtype;
  v_new_handler public.profiles%rowtype;
begin
  select * into v_patient
  from public.profiles
  where id = p_patient_id and role = 'patient';

  if not found then
    raise exception 'Child not found';
  end if;

  -- Current handler (or same auth user on the patient) may transfer
  if not exists (
    select 1 from public.profiles
    where id = v_patient.handler_id
      and user_id = auth.uid()
  ) and v_patient.user_id <> auth.uid() then
    raise exception 'Only the current owner can transfer this child';
  end if;

  select * into v_new_handler
  from public.profiles
  where id = p_new_handler_id
    and role in ('parent', 'therapist');

  if not found then
    raise exception 'New owner profile not found';
  end if;

  update public.profiles
  set
    handler_id = v_new_handler.id,
    user_id    = v_new_handler.user_id,
    -- Keep org stamp so the clinic still sees them under share rules
    clinic_id  = coalesce(v_patient.clinic_id, v_new_handler.clinic_id),
    updated_at = now()
  where id = p_patient_id
  returning * into v_patient;

  if v_patient.clinic_id is not null then
    perform public.ensure_patient_org_share(v_patient.id, v_patient.clinic_id, 'all');
  end if;

  return row_to_json(v_patient);
end;
$$;

-- ============================================================
-- 5. Leave organization (cascade kids) + join ensures shares
-- ============================================================
create or replace function public.leave_organization(p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  select * into v_profile
  from public.profiles
  where id = p_profile_id and user_id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;

  -- Clear org on this adult
  update public.profiles
  set clinic_id = null, updated_at = now()
  where id = p_profile_id;

  -- Mirror join: also clear kids this handler owns
  update public.profiles
  set clinic_id = null, updated_at = now()
  where handler_id = p_profile_id
    and role = 'patient';

  select * into v_profile from public.profiles where id = p_profile_id;
  return row_to_json(v_profile);
end;
$$;

create or replace function public.join_clinic(p_code text, p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic clinics%rowtype;
  r record;
begin
  select * into v_clinic from clinics where code = upper(p_code);
  if not found then
    raise exception 'Clinic not found';
  end if;

  update profiles
  set clinic_id = v_clinic.id, updated_at = now()
  where id = p_profile_id
    and user_id = auth.uid();

  update profiles
  set clinic_id = v_clinic.id, updated_at = now()
  where handler_id = p_profile_id
    and role = 'patient';

  -- Default share = all so the org can see history unless parent tightens later
  for r in
    select id from profiles
    where handler_id = p_profile_id
      and role = 'patient'
      and clinic_id = v_clinic.id
  loop
    perform public.ensure_patient_org_share(r.id, v_clinic.id, 'all');
  end loop;

  return row_to_json(v_clinic);
end;
$$;

-- When creating a patient already in an org, seed a share row
create or replace function public.create_patient(
  p_name text,
  p_handler_id uuid
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile profiles%rowtype;
  v_clinic_id uuid;
begin
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found or does not belong to you';
  end if;

  select clinic_id into v_clinic_id from profiles where id = p_handler_id;

  insert into profiles (user_id, name, role, handler_id, clinic_id)
  values (auth.uid(), p_name, 'patient', p_handler_id, v_clinic_id)
  returning * into v_profile;

  if v_clinic_id is not null then
    perform public.ensure_patient_org_share(v_profile.id, v_clinic_id, 'all');
  end if;

  return row_to_json(v_profile);
end;
$$;

-- Respect share_scope = none for non-owners in the org client list
create or replace function public.get_clinic_and_handler_patients(p_handler_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic_id uuid;
begin
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found';
  end if;

  select clinic_id into v_clinic_id from profiles where id = p_handler_id;

  return coalesce(
    (
      select json_agg(p order by p.name)
      from profiles p
      where p.role = 'patient'
        and (
          p.handler_id = p_handler_id
          or (
            v_clinic_id is not null
            and p.clinic_id = v_clinic_id
            and coalesce(
              (
                select s.share_scope
                from public.patient_org_shares s
                where s.patient_id = p.id and s.clinic_id = v_clinic_id
              ),
              'all'
            ) <> 'none'
          )
        )
    ),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 6. Report RPCs: honor share scopes for org viewers
-- ============================================================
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
    and (p_preset_id is null or preset_id = p_preset_id)
    and public.caller_can_see_patient_session(profile_id, preset_id);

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
         and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
       order by gs.started_at
     ) s),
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
       select
         id, started_at, ended_at, game_mode, num_pairs,
         messy, messy_tilt, messy_sideways, shuffle_mode,
         fade_percentage, total_correct, total_incorrect,
         correct_first_try, longest_streak, effective_deck_size,
         avg_response_correct_ms, avg_response_incorrect_ms, duration_seconds,
         preset_id, preset_name
       from game_sessions
       where profile_id = p_profile_id
         and public.caller_can_see_patient_session(profile_id, preset_id)
       order by started_at desc
       limit p_limit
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
           and public.caller_can_see_patient_session(profile_id, preset_id)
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
           and public.caller_can_see_patient_session(profile_id, preset_id)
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
         and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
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

create or replace function public.get_miss_tries(
  p_profile_id uuid,
  p_days       int  default 30,
  p_preset_id  uuid default null
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return json_build_object(
    'try1', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and (p_preset_id is null or gs.preset_id = p_preset_id)
        and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
        and se.event_type = 'incorrect'
        and se.streak_count <= 1
    ),
    'try2', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and (p_preset_id is null or gs.preset_id = p_preset_id)
        and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
        and se.event_type = 'incorrect'
        and se.streak_count = 2
    ),
    'try3', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and (p_preset_id is null or gs.preset_id = p_preset_id)
        and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
        and se.event_type = 'incorrect'
        and se.streak_count = 3
    ),
    'try4plus', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and (p_preset_id is null or gs.preset_id = p_preset_id)
        and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
        and se.event_type = 'incorrect'
        and se.streak_count >= 4
    ),
    'byCard', coalesce((
      select json_agg(row_to_json(c) order by c.later_misses desc, c.card_label)
      from (
        select
          coalesce(se.card_label, se.card_key, 'Card') as card_label,
          count(*) filter (where se.streak_count <= 1)::int as try1,
          count(*) filter (where se.streak_count = 2)::int as try2,
          count(*) filter (where se.streak_count = 3)::int as try3,
          count(*) filter (where se.streak_count >= 4)::int as try4plus,
          count(*) filter (where se.streak_count >= 2)::int as later_misses
        from session_events se
        join game_sessions gs on gs.id = se.session_id
        where gs.profile_id = p_profile_id
          and gs.started_at >= now() - (p_days || ' days')::interval
          and (p_preset_id is null or gs.preset_id = p_preset_id)
          and public.caller_can_see_patient_session(gs.profile_id, gs.preset_id)
          and se.event_type = 'incorrect'
        group by coalesce(se.card_label, se.card_key, 'Card')
        order by later_misses desc, card_label
        limit 12
      ) c
    ), '[]'::json)
  );
end;
$$;

-- Seed share rows for existing clinic-linked patients (default all).
-- Kids/clients are profiles.role = 'patient' (no public.patients table).
-- Idempotent: safe if 023 was partially applied or re-run.
insert into public.patient_org_shares (patient_id, clinic_id, share_scope)
select p.id, p.clinic_id, 'all'
from public.profiles p
where p.role = 'patient'
  and p.clinic_id is not null
on conflict (patient_id, clinic_id) do nothing;
