-- Migration 028: New accounts get the marketing-pack default preset
--
-- Marketing pack = built-in food cards (Admin: "Default (Built-in Cards)",
-- Match guest home: "Marketing demo deck"). There is no separate named pack
-- in datasets. Default setting = guest / marketing play in constants/guestPlay.ts
-- (Try DTT Match): 8 cards, infinite, messy + shuffle, leave 2 then 1,
-- gift every 5, unlimited fails, session ends when the 5 Pal stamps fill.
--
-- Applied when:
--   1) Match creates the auto player on first sign-in (ensure_profile)
--   2) Admin / web creates a child (create_patient)
--   3) Match asks for presets and that child still has none (get_presets)
-- Existing children who already have a preset are left alone.
--
-- Apply on Brock149's Project (ezuqimfzgrcmyphngezn).

do $$
begin
  if to_regclass('public.profile_presets') is null then
    raise exception
      'Migration 028 stopped: public.profile_presets is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
  if to_regprocedure('public.caller_can_play_as_patient(uuid)') is null then
    raise exception
      'Migration 028 stopped: run 027 first (caller_can_play_as_patient is missing).';
  end if;
end;
$$;

-- Built-in food deck + guest marketing rules. dataset_id null = marketing pack.
create or replace function public.marketing_pack_default_config()
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'game_mode', 'infinite',
    'num_pairs', 8,
    'messy', true,
    'messy_tilt', true,
    'messy_rotation', true,
    'messy_flip', true,
    'shuffle', true,
    'dataset_id', null,
    'cards_left_after_incorrect', 2,
    'step_down_on_repeat_miss', true,
    'infinite_goal', 0,
    'max_incorrect', 0,
    'corrects_to_gift', 5,
    'end_on_stamp_row', true,
    'preset_label', null
  );
$$;

revoke all on function public.marketing_pack_default_config() from public, anon, authenticated;

-- Attach the marketing default only when this child has zero presets.
create or replace function public.attach_marketing_default_preset(p_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient   public.profiles%rowtype;
  v_preset_id uuid;
  v_role      text;
  v_clinic_id uuid;
begin
  if p_profile_id is null then
    return null;
  end if;

  select * into v_patient
  from public.profiles
  where id = p_profile_id and role = 'patient';

  if not found then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_profile_id::text));

  select id into v_preset_id
  from public.profile_presets
  where profile_id = p_profile_id
  order by created_at
  limit 1;

  if v_preset_id is not null then
    return v_preset_id;
  end if;

  v_role := public.preset_role_for_caller(p_profile_id);
  if v_role is null then
    -- Match-first auto player: login owns the child, no parent/therapist row yet.
    v_role := 'parent';
  end if;

  if v_role = 'clinic' then
    v_clinic_id := v_patient.clinic_id;
  else
    v_clinic_id := null;
  end if;

  insert into public.profile_presets (profile_id, name, config, created_by_role, clinic_id)
  values (
    p_profile_id,
    'Try DTT Match',
    public.marketing_pack_default_config(),
    v_role,
    v_clinic_id
  )
  returning id into v_preset_id;

  insert into public.profile_settings (profile_id, key, value, locked_by_clinic)
  values (p_profile_id, 'active_preset_id', to_jsonb(v_preset_id::text), false)
  on conflict (profile_id, key)
  do update set
    value            = excluded.value,
    locked_by_clinic = false;

  return v_preset_id;
end;
$$;

revoke all on function public.attach_marketing_default_preset(uuid) from public, anon, authenticated;

create or replace function public.ensure_default_preset(p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preset_id uuid;
  v_preset    public.profile_presets%rowtype;
begin
  if not public.caller_can_play_as_patient(p_profile_id)
     and not public.caller_is_patient_owner(p_profile_id)
  then
    raise exception 'Access denied';
  end if;

  v_preset_id := public.attach_marketing_default_preset(p_profile_id);
  if v_preset_id is null then
    return null;
  end if;

  select * into v_preset from public.profile_presets where id = v_preset_id;
  return row_to_json(v_preset);
end;
$$;

grant execute on function public.ensure_default_preset(uuid) to authenticated;

-- Match first sign-in: auto player also gets the marketing default.
create or replace function public.ensure_profile(
  p_name text default 'Player',
  p_role text default 'patient'
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile profiles%rowtype;
begin
  select * into v_profile
  from profiles
  where user_id = v_user_id and role = p_role
  limit 1;

  if found then
    if v_profile.role = 'patient' then
      perform public.attach_marketing_default_preset(v_profile.id);
    end if;
    return row_to_json(v_profile);
  end if;

  if p_role = 'patient' then
    select * into v_profile from profiles where user_id = v_user_id limit 1;
    if found then
      if v_profile.role = 'patient' then
        perform public.attach_marketing_default_preset(v_profile.id);
      end if;
      return row_to_json(v_profile);
    end if;
  end if;

  insert into profiles (user_id, name, role)
  values (v_user_id, p_name, p_role)
  returning * into v_profile;

  if v_profile.role = 'patient' then
    perform public.attach_marketing_default_preset(v_profile.id);
  end if;

  return row_to_json(v_profile);
end;
$$;

-- Admin / web Add Client: child can play and track without a custom preset.
create or replace function public.create_patient(
  p_name text,
  p_handler_id uuid
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_handler   profiles%rowtype;
  v_profile   profiles%rowtype;
  v_clinic_id uuid;
begin
  select * into v_handler
  from profiles
  where id = p_handler_id and user_id = auth.uid();

  if not found then
    raise exception 'Handler profile not found or does not belong to you';
  end if;

  if v_handler.role = 'parent' then
    v_clinic_id := null;
  else
    v_clinic_id := v_handler.clinic_id;
    if v_clinic_id is null then
      select clinic_id into v_clinic_id
      from public.profile_org_memberships
      where profile_id = p_handler_id
      order by joined_at
      limit 1;
    end if;
  end if;

  insert into profiles (user_id, name, role, handler_id, clinic_id)
  values (auth.uid(), p_name, 'patient', p_handler_id, v_clinic_id)
  returning * into v_profile;

  if v_clinic_id is not null then
    perform public.ensure_patient_org_share(v_profile.id, v_clinic_id, 'all');
  end if;

  perform public.attach_marketing_default_preset(v_profile.id);

  return row_to_json(v_profile);
end;
$$;

-- Opening Match (or Admin presets) on a child with no setup still gets the default.
create or replace function public.get_presets(p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_id uuid;
begin
  if not public.caller_is_patient_owner(p_profile_id)
     and public.caller_share_scope_for_patient(p_profile_id) = 'none'
  then
    raise exception 'Access denied';
  end if;

  if not exists (
    select 1 from public.profile_presets where profile_id = p_profile_id
  ) then
    perform public.attach_marketing_default_preset(p_profile_id);
  end if;

  select trim(both '"' from value::text)::uuid into v_active_id
  from public.profile_settings
  where profile_id = p_profile_id
    and key = 'active_preset_id';

  if v_active_id is null then
    select id into v_active_id
    from public.profile_presets
    where profile_id = p_profile_id
    order by created_at
    limit 1;
  end if;

  return coalesce(
    (
      select json_agg(
        json_build_object(
          'id',              pp.id,
          'name',            pp.name,
          'config',          pp.config,
          'created_by_role', pp.created_by_role,
          'clinic_id',       pp.clinic_id,
          'clinic_name',     c.name,
          'is_active',       pp.id = v_active_id,
          'created_at',      pp.created_at,
          'updated_at',      pp.updated_at
        )
        order by pp.created_by_role, coalesce(c.name, ''), pp.created_at
      )
      from public.profile_presets pp
      left join public.clinics c on c.id = pp.clinic_id
      where pp.profile_id = p_profile_id
    ),
    '[]'::json
  );
end;
$$;
