-- A therapist who creates a child is that child's handler. create_preset
-- treated every handler as a parent, so a therapist account's presets were
-- saved as parent presets. The account role decides the preset:
--   parent account  -> home (parent) preset
--   therapist account -> clinic preset
-- Run in the Supabase SQL editor after 016_multi_preset.sql.

create or replace function public.preset_role_for_caller(p_profile_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.profiles patient
    join public.profiles caller
      on caller.user_id = auth.uid()
     and caller.role = 'therapist'
    where patient.id = p_profile_id
      and (
        patient.handler_id = caller.id
        or (
          patient.clinic_id is not null
          and caller.clinic_id is not null
          and patient.clinic_id = caller.clinic_id
        )
      )
  ) then
    return 'clinic';
  end if;

  if exists (
    select 1
    from public.profiles patient
    join public.profiles caller
      on caller.user_id = auth.uid()
     and caller.role = 'parent'
     and patient.handler_id = caller.id
    where patient.id = p_profile_id
  ) then
    return 'parent';
  end if;

  return null;
end;
$$;

revoke all on function public.preset_role_for_caller(uuid) from public, anon, authenticated;

-- Presets a therapist saved while they were the handler were tagged parent.
update public.profile_presets pp
set created_by_role = 'clinic'
where pp.created_by_role = 'parent'
  and exists (
    select 1
    from public.profiles patient
    join public.profiles handler on handler.id = patient.handler_id
    where patient.id = pp.profile_id
      and handler.role = 'therapist'
  );

create or replace function public.create_preset(
  p_profile_id uuid,
  p_name       text,
  p_config     jsonb
) returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_role   text;
  v_preset public.profile_presets%rowtype;
begin
  v_role := public.preset_role_for_caller(p_profile_id);
  if v_role is null then
    raise exception 'Access denied';
  end if;

  insert into public.profile_presets (profile_id, name, config, created_by_role)
  values (p_profile_id, p_name, p_config, v_role)
  returning * into v_preset;

  return row_to_json(v_preset);
end;
$$;

create or replace function public.update_preset(
  p_preset_id uuid,
  p_name      text,
  p_config    jsonb
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_preset      public.profile_presets%rowtype;
  v_caller_role text;
begin
  select * into v_preset from public.profile_presets where id = p_preset_id;
  if not found then raise exception 'Preset not found'; end if;

  v_caller_role := public.preset_role_for_caller(v_preset.profile_id);
  if v_caller_role is null then
    raise exception 'Access denied';
  end if;

  if v_caller_role <> v_preset.created_by_role then
    raise exception 'You can only edit presets you created';
  end if;

  update public.profile_presets
  set name = p_name, config = p_config, updated_at = now()
  where id = p_preset_id;
end;
$$;

create or replace function public.delete_preset(p_preset_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_preset      public.profile_presets%rowtype;
  v_caller_role text;
begin
  select * into v_preset from public.profile_presets where id = p_preset_id;
  if not found then raise exception 'Preset not found'; end if;

  v_caller_role := public.preset_role_for_caller(v_preset.profile_id);
  if v_caller_role is null then
    raise exception 'Access denied';
  end if;

  if v_caller_role <> v_preset.created_by_role then
    raise exception 'You can only delete presets you created';
  end if;

  delete from public.profile_presets where id = p_preset_id;
end;
$$;
