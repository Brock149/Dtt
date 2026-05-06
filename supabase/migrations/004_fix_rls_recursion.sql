-- Fix: infinite recursion in RLS policies added in 003.
--
-- Root cause: policies on "profiles" had subqueries that SELECTed
-- from "profiles" again, triggering the same policy → infinite loop.
-- Solution: wrap those subqueries in SECURITY DEFINER functions,
-- which bypass RLS and break the recursion chain.

-- ============================================================
-- 1. Helper functions (SECURITY DEFINER = bypass RLS)
-- ============================================================

-- Returns all profile IDs that belong to the calling auth user.
-- Used to check "is this profile mine?" without recursing.
create or replace function public.get_my_profile_ids()
returns setof uuid
language sql security definer set search_path = public
as $$
  select id from profiles where user_id = auth.uid();
$$;

-- Returns all patient profile IDs managed by the calling user
-- (i.e. patients whose handler_id points to one of the user's profiles).
create or replace function public.get_my_patient_ids()
returns setof uuid
language sql security definer set search_path = public
as $$
  select id from profiles
  where handler_id in (select id from profiles where user_id = auth.uid());
$$;

-- ============================================================
-- 2. Drop all policies from 003 that cause recursion
-- ============================================================

drop policy if exists "Handlers insert patient profiles"  on public.profiles;
drop policy if exists "Handlers view own patients"        on public.profiles;
drop policy if exists "Handlers update own patients"      on public.profiles;
drop policy if exists "Handlers view patient sessions"    on public.game_sessions;
drop policy if exists "Handlers view patient events"      on public.session_events;
drop policy if exists "Handlers manage patient settings"  on public.profile_settings;

-- ============================================================
-- 3. Recreate policies using the helper functions
-- ============================================================

-- Handlers can read profiles where handler_id = one of their own profiles
create policy "Handlers view own patients"
  on public.profiles for select
  using (handler_id in (select get_my_profile_ids()));

-- Handlers can update those same patient profiles
create policy "Handlers update own patients"
  on public.profiles for update
  using  (handler_id in (select get_my_profile_ids()))
  with check (handler_id in (select get_my_profile_ids()));

-- Handlers can read game sessions for their patients
create policy "Handlers view patient sessions"
  on public.game_sessions for select
  using (profile_id in (select get_my_patient_ids()));

-- Handlers can read session events for their patients
create policy "Handlers view patient events"
  on public.session_events for select
  using (
    session_id in (
      select id from game_sessions
      where profile_id in (select get_my_patient_ids())
    )
  );

-- Handlers can read/write profile_settings for their patients
create policy "Handlers manage patient settings"
  on public.profile_settings for all
  using  (profile_id in (select get_my_patient_ids()))
  with check (profile_id in (select get_my_patient_ids()));

-- NOTE: "Handlers insert patient profiles" is intentionally NOT
-- recreated. The create_patient() RPC is SECURITY DEFINER and
-- handles all patient creation, so no INSERT policy is needed.
-- Direct inserts are already covered by "Users manage own profiles".
