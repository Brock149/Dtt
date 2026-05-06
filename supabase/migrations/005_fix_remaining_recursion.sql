-- Fix all remaining recursive RLS policies from migration 001.
--
-- The root cause: policies on tables like cards/datasets/sessions
-- contained subqueries on "profiles", which in turn triggered the
-- "Therapists view clinic profiles" SELECT policy on profiles —
-- which itself queried profiles again → infinite recursion.
--
-- Solution: extend the SECURITY DEFINER helper functions from 004
-- and use them in ALL policies that reference profiles.

-- ============================================================
-- 1. Add a clinic-ID helper (complements get_my_profile_ids)
-- ============================================================
create or replace function public.get_my_clinic_ids()
returns setof uuid
language sql security definer set search_path = public
as $$
  select distinct clinic_id
  from profiles
  where user_id = auth.uid()
    and clinic_id is not null;
$$;

-- ============================================================
-- 2. Fix the remaining recursive policy on profiles itself
-- ============================================================
drop policy if exists "Therapists view clinic profiles" on public.profiles;
create policy "Therapists view clinic profiles"
  on public.profiles for select
  using (clinic_id in (select get_my_clinic_ids()));

-- ============================================================
-- 3. Fix datasets policies
-- ============================================================
drop policy if exists "Dataset owners manage"       on public.datasets;
drop policy if exists "Clinic members read datasets" on public.datasets;

create policy "Dataset owners manage"
  on public.datasets for all
  using  (owner_id in (select get_my_profile_ids()))
  with check (owner_id in (select get_my_profile_ids()));

create policy "Clinic members read datasets"
  on public.datasets for select
  using (clinic_id in (select get_my_clinic_ids()));

-- ============================================================
-- 4. Fix cards policies
-- ============================================================
drop policy if exists "Cards follow dataset access" on public.cards;

create policy "Cards follow dataset access"
  on public.cards for all
  using (
    dataset_id in (
      select id from public.datasets
      where owner_id in (select get_my_profile_ids())
         or clinic_id in (select get_my_clinic_ids())
    )
  )
  with check (
    dataset_id in (
      select id from public.datasets
      where owner_id in (select get_my_profile_ids())
    )
  );

-- ============================================================
-- 5. Fix game_sessions policies
-- ============================================================
drop policy if exists "Session owners manage"        on public.game_sessions;
drop policy if exists "Therapists view clinic sessions" on public.game_sessions;

create policy "Session owners manage"
  on public.game_sessions for all
  using  (profile_id in (select get_my_profile_ids()))
  with check (profile_id in (select get_my_profile_ids()));

create policy "Therapists view clinic sessions"
  on public.game_sessions for select
  using (
    profile_id in (
      select id from public.profiles
      where clinic_id in (select get_my_clinic_ids())
    )
  );

-- ============================================================
-- 6. Fix session_events policies
-- ============================================================
drop policy if exists "Event owners manage"           on public.session_events;
drop policy if exists "Therapists view clinic events" on public.session_events;

create policy "Event owners manage"
  on public.session_events for all
  using (
    session_id in (
      select id from public.game_sessions
      where profile_id in (select get_my_profile_ids())
    )
  )
  with check (
    session_id in (
      select id from public.game_sessions
      where profile_id in (select get_my_profile_ids())
    )
  );

create policy "Therapists view clinic events"
  on public.session_events for select
  using (
    session_id in (
      select id from public.game_sessions
      where profile_id in (
        select id from public.profiles
        where clinic_id in (select get_my_clinic_ids())
      )
    )
  );

-- ============================================================
-- 7. Fix profile_settings policies
-- ============================================================
drop policy if exists "Settings owners manage" on public.profile_settings;

create policy "Settings owners manage"
  on public.profile_settings for all
  using  (profile_id in (select get_my_profile_ids()))
  with check (profile_id in (select get_my_profile_ids()));

-- ============================================================
-- 8. Fix clinic_setting_presets policies
-- ============================================================
drop policy if exists "Clinic members read presets" on public.clinic_setting_presets;

create policy "Clinic members read presets"
  on public.clinic_setting_presets for select
  using (clinic_id in (select get_my_clinic_ids()));
