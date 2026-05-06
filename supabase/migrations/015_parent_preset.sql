-- Migration 015: Parent Preset + Bilateral Active Control
--
-- Changes:
--   1. Rename any stored 'home' active_preset values to 'parent'
--   2. Replace set_active_preset — now accepts 'parent'|'clinic' and also
--      allows clinic therapists (not just the handler) to call it.
--   3. Add set_parent_config — handler/parent writes their own preset config.
--      The clinic can never overwrite this.
--   4. Add get_parent_config — returns the parent's preset config blob.
--      Callable by both the handler and any clinic therapist for this patient.
--   5. Replace get_preset_info — returns both config states so the game app
--      and admin app can render the correct preset UI in one round-trip.
--
-- Run in Supabase SQL Editor after 014_clinic_preset_system.sql.

-- ============================================================
-- 1. Rename stored 'home' values → 'parent'
-- ============================================================
update public.profile_settings
set value = '"parent"'
where key = 'active_preset'
  and value::text = '"home"';

-- ============================================================
-- 2. Replace set_active_preset
--    Now accepts 'parent' | 'clinic'.
--    Authorized callers:
--      a) The patient's direct handler (parent)
--      b) A therapist whose clinic_id matches the patient's clinic_id
-- ============================================================
create or replace function public.set_active_preset(
  p_profile_id uuid,
  p_preset     text   -- 'parent' or 'clinic'
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_preset not in ('parent', 'clinic') then
    raise exception 'Invalid preset value: must be ''parent'' or ''clinic''';
  end if;

  -- Authorize: handler OR clinic therapist
  if not exists (
    select 1 from profiles p
    where p.id = p_profile_id
      and (
        -- Caller is the direct handler (parent)
        p.handler_id in (
          select id from profiles where user_id = auth.uid()
        )
        or
        -- Caller is a therapist in the same clinic as the patient
        (
          p.clinic_id is not null
          and p.clinic_id in (
            select clinic_id from profiles
            where user_id = auth.uid()
              and role = 'therapist'
              and clinic_id is not null
          )
        )
      )
  ) then
    raise exception 'Profile not found or access denied';
  end if;

  insert into profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, 'active_preset', to_jsonb(p_preset), false)
  on conflict (profile_id, key)
  do update set
    value            = to_jsonb(p_preset),
    locked_by_clinic = false;  -- active_preset is always parent-controlled
end;
$$;

-- ============================================================
-- 3. set_parent_config
--    Only the patient's direct handler (parent) can write this.
--    The clinic can read it but never overwrite it.
-- ============================================================
create or replace function public.set_parent_config(
  p_profile_id uuid,
  p_config     jsonb
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- Only the handler can write parent config
  if not exists (
    select 1 from profiles
    where id         = p_profile_id
      and handler_id in (
        select id from profiles where user_id = auth.uid()
      )
  ) then
    raise exception 'Only the patient''s handler can set the parent config';
  end if;

  insert into profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, 'parent_config', p_config, false)
  on conflict (profile_id, key)
  do update set
    value            = p_config,
    locked_by_clinic = false;
end;
$$;

-- ============================================================
-- 4. get_parent_config
--    Returns the parent's config blob or null.
--    Callable by the handler OR any clinic therapist for this patient.
-- ============================================================
create or replace function public.get_parent_config(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_config jsonb;
begin
  select value into v_config
  from profile_settings
  where profile_id = p_profile_id
    and key        = 'parent_config';

  return v_config;
end;
$$;

-- ============================================================
-- 5. Replace get_preset_info
--    Returns a single JSON object with everything both apps need
--    to render the preset chooser and route the play action:
--
--    has_clinic_config   — clinic has pushed a locked config
--    has_parent_config   — parent has saved their own config
--    active_preset       — 'parent' (default) or 'clinic'
--    clinic_preset_label — friendly name from clinic config blob
--    parent_preset_label — friendly name from parent config blob
-- ============================================================
create or replace function public.get_preset_info(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_clinic_config     jsonb;
  v_parent_config     jsonb;
  v_active_preset     text;
  v_clinic_label      text;
  v_parent_label      text;
begin
  -- Clinic locked config
  select value into v_clinic_config
  from profile_settings
  where profile_id     = p_profile_id
    and key            = 'game_config'
    and locked_by_clinic = true;

  -- Parent config
  select value into v_parent_config
  from profile_settings
  where profile_id = p_profile_id
    and key        = 'parent_config';

  -- Active preset choice (strip surrounding JSON quotes)
  select trim(both '"' from value::text) into v_active_preset
  from profile_settings
  where profile_id = p_profile_id
    and key        = 'active_preset';

  v_active_preset := coalesce(v_active_preset, 'parent');

  -- Labels embedded in each config blob
  if v_clinic_config is not null then
    v_clinic_label := v_clinic_config->>'preset_label';
  end if;

  if v_parent_config is not null then
    v_parent_label := v_parent_config->>'preset_label';
  end if;

  return json_build_object(
    'has_clinic_config',   v_clinic_config is not null,
    'has_parent_config',   v_parent_config is not null,
    'active_preset',       v_active_preset,
    'clinic_preset_label', v_clinic_label,
    'parent_preset_label', v_parent_label
  );
end;
$$;
