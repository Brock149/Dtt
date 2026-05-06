-- DTT Admin: Schema additions for handler/patient relationship
-- Run this in the Supabase SQL Editor AFTER 001 and 002.

-- ============================================================
-- 1. Add handler_id to profiles
--    A patient profile can reference the admin/parent profile
--    that "owns" and manages them. This persists across clinic
--    changes — the parent always keeps their child's history.
-- ============================================================
alter table public.profiles
  add column if not exists handler_id uuid references public.profiles(id) on delete set null;

create index if not exists idx_profiles_handler on public.profiles(handler_id);

-- ============================================================
-- 2. Replace fade_percentage with cards_left_after_incorrect
--    The old column stays so existing data is preserved.
--    New sessions will use the new column.
-- ============================================================
alter table public.game_sessions
  add column if not exists cards_left_after_incorrect int not null default 1;

-- ============================================================
-- 3. New RLS policies for handler→patient access
--    (drop first since CREATE POLICY has no IF NOT EXISTS)
-- ============================================================

drop policy if exists "Handlers view own patients" on public.profiles;
create policy "Handlers view own patients"
  on public.profiles for select
  using (
    handler_id in (
      select id from public.profiles where user_id = auth.uid()
    )
  );

drop policy if exists "Handlers update own patients" on public.profiles;
create policy "Handlers update own patients"
  on public.profiles for update
  using (
    handler_id in (
      select id from public.profiles where user_id = auth.uid()
    )
  )
  with check (
    handler_id in (
      select id from public.profiles where user_id = auth.uid()
    )
  );

drop policy if exists "Handlers insert patient profiles" on public.profiles;
create policy "Handlers insert patient profiles"
  on public.profiles for insert
  with check (
    user_id = auth.uid()
    or
    handler_id in (
      select id from public.profiles where user_id = auth.uid()
    )
  );

drop policy if exists "Handlers view patient sessions" on public.game_sessions;
create policy "Handlers view patient sessions"
  on public.game_sessions for select
  using (
    profile_id in (
      select id from public.profiles
      where handler_id in (
        select id from public.profiles where user_id = auth.uid()
      )
    )
  );

drop policy if exists "Handlers view patient events" on public.session_events;
create policy "Handlers view patient events"
  on public.session_events for select
  using (
    session_id in (
      select id from public.game_sessions
      where profile_id in (
        select id from public.profiles
        where handler_id in (
          select id from public.profiles where user_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "Handlers manage patient settings" on public.profile_settings;
create policy "Handlers manage patient settings"
  on public.profile_settings for all
  using (
    profile_id in (
      select id from public.profiles
      where handler_id in (
        select id from public.profiles where user_id = auth.uid()
      )
    )
  )
  with check (
    profile_id in (
      select id from public.profiles
      where handler_id in (
        select id from public.profiles where user_id = auth.uid()
      )
    )
  );

-- ============================================================
-- 4. New / updated RPC functions for the admin app
-- ============================================================

-- Returns ALL profiles for the calling user (any role)
-- Replaces the game's get_my_profiles which also returns all,
-- but this one is explicit and safe for both apps.
create or replace function public.get_all_my_profiles()
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(p order by p.created_at)
     from profiles p
     where p.user_id = auth.uid()),
    '[]'::json
  );
end;
$$;

-- Create a patient profile managed by a handler profile
create or replace function public.create_patient(
  p_name text,
  p_handler_id uuid
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_profile profiles%rowtype;
  v_clinic_id uuid;
begin
  -- Verify the handler profile belongs to the calling user
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found or does not belong to you';
  end if;

  -- Inherit clinic from handler if they have one
  select clinic_id into v_clinic_id from profiles where id = p_handler_id;

  insert into profiles (user_id, name, role, handler_id, clinic_id)
  values (auth.uid(), p_name, 'patient', p_handler_id, v_clinic_id)
  returning * into v_profile;

  return row_to_json(v_profile);
end;
$$;

-- Get all patient profiles managed by a specific handler profile
create or replace function public.get_my_patients(p_handler_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  -- Verify the handler belongs to the calling user
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found';
  end if;

  return coalesce(
    (select json_agg(p order by p.name)
     from profiles p
     where p.handler_id = p_handler_id),
    '[]'::json
  );
end;
$$;

-- Get all patients visible to this admin:
-- 1. Patients they directly manage (handler_id = their profile)
-- 2. Patients in the same clinic (if admin has a clinic)
create or replace function public.get_clinic_and_handler_patients(p_handler_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic_id uuid;
begin
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found';
  end if;

  select clinic_id into v_clinic_id from profiles where id = p_handler_id;

  return coalesce(
    (select json_agg(p order by p.name)
     from profiles p
     where p.role = 'patient'
       and (
         p.handler_id = p_handler_id
         or (v_clinic_id is not null and p.clinic_id = v_clinic_id)
       )
    ),
    '[]'::json
  );
end;
$$;

-- Get datasets visible to a handler:
-- 1. Datasets owned by ANY profile belonging to this user
-- 2. Datasets belonging to their clinic
create or replace function public.get_handler_datasets(p_handler_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic_id uuid;
begin
  if not exists (select 1 from profiles where id = p_handler_id and user_id = auth.uid()) then
    raise exception 'Handler profile not found';
  end if;

  select clinic_id into v_clinic_id from profiles where id = p_handler_id;

  return coalesce(
    (select json_agg(row_to_json(d) order by d.created_at desc)
     from (
       select ds.*, count(c.id)::int as card_count
       from datasets ds
       left join cards c on c.dataset_id = ds.id
       where
         -- Any dataset owned by any profile of this user
         ds.owner_id in (select id from profiles where user_id = auth.uid())
         -- Or clinic-shared datasets
         or (v_clinic_id is not null and ds.clinic_id = v_clinic_id)
       group by ds.id
       order by ds.created_at desc
     ) d),
    '[]'::json
  );
end;
$$;

-- Upsert a locked game config for a patient (called by admin app)
create or replace function public.set_patient_config(
  p_patient_id uuid,
  p_config jsonb
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- Only the patient's handler or a clinic therapist can set this
  if not exists (
    select 1 from profiles patient
    where patient.id = p_patient_id
      and (
        patient.handler_id in (select id from profiles where user_id = auth.uid())
        or patient.clinic_id in (
          select clinic_id from profiles
          where user_id = auth.uid()
            and role in ('therapist', 'parent')
            and clinic_id is not null
        )
      )
  ) then
    raise exception 'Not authorized to configure this patient';
  end if;

  insert into profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_patient_id, 'game_config', p_config, true)
  on conflict (profile_id, key)
  do update set
    value = excluded.value,
    locked_by_clinic = true,
    updated_at = now();
end;
$$;

-- The game app calls this to get its locked config (if any)
-- Returns null if no config set, so the game uses its own defaults
create or replace function public.get_locked_config(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return (
    select value
    from profile_settings
    where profile_id = p_profile_id
      and key = 'game_config'
      and locked_by_clinic = true
    limit 1
  );
end;
$$;

-- ============================================================
-- 5. Update ensure_profile to NOT override if a non-patient
--    profile already exists for this user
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
  -- Look for existing profile with matching role first
  select * into v_profile
  from profiles
  where user_id = v_user_id and role = p_role
  limit 1;

  if found then
    return row_to_json(v_profile);
  end if;

  -- If asking for patient and user has any profile, return first one
  if p_role = 'patient' then
    select * into v_profile from profiles where user_id = v_user_id limit 1;
    if found then
      return row_to_json(v_profile);
    end if;
  end if;

  -- Create new profile
  insert into profiles (user_id, name, role)
  values (v_user_id, p_name, p_role)
  returning * into v_profile;

  return row_to_json(v_profile);
end;
$$;
