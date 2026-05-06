-- Migration 014: Clinic Preset System
--
-- Changes:
--   1. Fix join_clinic — cascades clinic_id to the handler's existing patient
--      profiles. Previously only the handler profile row was updated, leaving
--      pre-existing patients with clinic_id = NULL and invisible to the clinic.
--   2. Add set_active_preset — parent/handler chooses 'home' or 'clinic' for
--      a patient profile. Stored as a non-lockable profile_settings row so the
--      clinic can never override the parent's choice.
--   3. Add get_preset_info — single call the game app makes to determine
--      whether a clinic config exists and which preset is currently active.
--
-- Run in Supabase SQL Editor after 013_precomputed_response_times.sql.

-- ============================================================
-- 1. Fix join_clinic: propagate clinic_id to existing patients
-- ============================================================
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

  -- Update the joining handler profile
  update profiles
  set clinic_id = v_clinic.id
  where id = p_profile_id
    and user_id = auth.uid();

  -- Propagate to all existing patients managed by this handler so they
  -- immediately appear in the clinic's client list
  update profiles
  set clinic_id = v_clinic.id
  where handler_id = p_profile_id
    and role = 'patient';

  return row_to_json(v_clinic);
end;
$$;

-- ============================================================
-- 2. set_active_preset
--    The parent/handler writes 'home' or 'clinic' for a patient.
--    locked_by_clinic is always forced to false so the clinic
--    can never take away the parent's final say.
-- ============================================================
create or replace function public.set_active_preset(
  p_profile_id uuid,
  p_preset     text   -- must be 'home' or 'clinic'
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- Verify the caller owns this profile directly or is the handler
  if not exists (
    select 1 from profiles
    where id = p_profile_id
      and (
        user_id = auth.uid()
        or handler_id in (
          select id from profiles where user_id = auth.uid()
        )
      )
  ) then
    raise exception 'Profile not found or access denied';
  end if;

  if p_preset not in ('home', 'clinic') then
    raise exception 'Invalid preset value: must be ''home'' or ''clinic''';
  end if;

  insert into profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, 'active_preset', to_jsonb(p_preset), false)
  on conflict (profile_id, key)
  do update set
    value          = to_jsonb(p_preset),
    locked_by_clinic = false;  -- parent always controls this key
end;
$$;

-- ============================================================
-- 3. get_preset_info
--    Returns the three pieces the game app needs in one call:
--      has_clinic_config — clinic has pushed a locked config
--      active_preset     — 'home' (default) or 'clinic'
--      preset_label      — friendly name the clinic attached to
--                          their config, e.g. "Toys Focus — 6 pairs"
-- ============================================================
create or replace function public.get_preset_info(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_config        jsonb;
  v_active_preset text;
  v_preset_label  text;
begin
  -- Check for a clinic-locked game_config
  select value into v_config
  from profile_settings
  where profile_id     = p_profile_id
    and key            = 'game_config'
    and locked_by_clinic = true;

  -- Read parent's preset choice (stored as a JSON string, e.g. "home")
  select trim(both '"' from value::text) into v_active_preset
  from profile_settings
  where profile_id = p_profile_id
    and key        = 'active_preset';

  -- Default to 'home' when not yet set
  v_active_preset := coalesce(v_active_preset, 'home');

  -- Pull the label out of the clinic config blob
  if v_config is not null then
    v_preset_label := v_config->>'preset_label';
  end if;

  return json_build_object(
    'has_clinic_config', v_config is not null,
    'active_preset',     v_active_preset,
    'preset_label',      v_preset_label
  );
end;
$$;
