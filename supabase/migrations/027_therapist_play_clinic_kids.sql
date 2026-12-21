-- Migration 027: Therapists can play Match as clinic / shared kids
--
-- Match listed players with get_my_profiles, which only returned profiles
-- whose user_id is the signed-in login. After HIPAA lockdown, parent-owned
-- and transferred kids keep the parent's user_id, so a clinic therapist
-- could see those kids in Admin but not open them in Match.
--
-- Parents still see only kids they own. Therapists see kids they handle
-- plus kids shared with their org (same rule as Admin client list).
-- Session rows still save on the child's profile_id.
--
-- Apply after 025 and 026 on Brock149's Project (ezuqimfzgrcmyphngezn).

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception
      'Migration 027 stopped: public.profiles is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
  if to_regprocedure('public.caller_is_therapist()') is null then
    raise exception
      'Migration 027 stopped: run 026 first (caller_is_therapist is missing).';
  end if;
  if to_regprocedure('public.caller_share_scope_for_patient(uuid)') is null then
    raise exception
      'Migration 027 stopped: run 025 first (caller_share_scope_for_patient is missing).';
  end if;
end;
$$;

-- True when this login may run Match as this child and save trial data
-- on that child's profile. Parents: own kids only. Therapists: caseload
-- + shared / clinic-stamped kids. Does not let parents browse other families.
create or replace function public.caller_can_play_as_patient(p_patient_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_patient_id is null then
    return false;
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_patient_id and role = 'patient'
  ) then
    return false;
  end if;

  if public.caller_is_patient_owner(p_patient_id) then
    return true;
  end if;

  if public.caller_is_therapist()
     and public.caller_share_scope_for_patient(p_patient_id) <> 'none'
  then
    return true;
  end if;

  return false;
end;
$$;

-- Match player list: own profiles, plus clinic/shared kids for therapists.
create or replace function public.get_my_profiles()
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  return coalesce(
    (
      select json_agg(p order by p.role, p.name)
      from public.profiles p
      where p.user_id = auth.uid()
         or (
           p.role = 'patient'
           and public.caller_can_play_as_patient(p.id)
         )
    ),
    '[]'::json
  );
end;
$$;

-- Play sessions must land on a child this login is allowed to play as.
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
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session game_sessions%rowtype;
  v_name    text;
begin
  if not public.caller_can_play_as_patient(p_profile_id) then
    raise exception 'You can only save play for a child on this account or a clinic child shared with your organization';
  end if;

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

-- Therapists may switch the active preset for a clinic child they can play as.
create or replace function public.set_active_preset_id(
  p_profile_id uuid,
  p_preset_id  uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profile_presets
    where id = p_preset_id and profile_id = p_profile_id
  ) then
    raise exception 'Preset not found for this profile';
  end if;

  if not public.caller_can_play_as_patient(p_profile_id) then
    raise exception 'Access denied';
  end if;

  insert into public.profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, 'active_preset_id', to_jsonb(p_preset_id::text), false)
  on conflict (profile_id, key)
  do update set
    value            = to_jsonb(p_preset_id::text),
    locked_by_clinic = false;
end;
$$;
