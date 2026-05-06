-- Migration 016: Multi-Preset System
--
-- Replaces the single clinic/parent config blobs with a proper
-- profile_presets table. Both the parent and the clinic can create
-- as many named presets as they want. One preset per patient is
-- "active" at a time; either side can switch it.
--
-- Migration path for existing data:
--   game_config  (locked_by_clinic = true)  → clinic preset row
--   parent_config                            → parent preset row
--   active_preset ('clinic'|'parent')        → active_preset_id (uuid)
--
-- Run after 015_parent_preset.sql.

-- ============================================================
-- 1. Create profile_presets table
-- ============================================================
create table if not exists public.profile_presets (
  id              uuid        primary key default gen_random_uuid(),
  profile_id      uuid        not null references public.profiles(id) on delete cascade,
  name            text        not null,
  config          jsonb       not null default '{}',
  created_by_role text        not null check (created_by_role in ('parent', 'clinic')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists idx_profile_presets_profile on public.profile_presets(profile_id);

-- All access is via security definer RPCs; enable RLS with no policies (deny-all default).
alter table public.profile_presets enable row level security;

-- ============================================================
-- 2. Migrate existing clinic configs → clinic preset rows
-- ============================================================
insert into public.profile_presets (profile_id, name, config, created_by_role)
select
  ps.profile_id,
  coalesce(nullif(trim(ps.value->>'preset_label'), ''), 'Clinic Config'),
  ps.value - 'preset_label',
  'clinic'
from public.profile_settings ps
where ps.key = 'game_config'
  and ps.locked_by_clinic = true
on conflict do nothing;

-- ============================================================
-- 3. Migrate existing parent configs → parent preset rows
-- ============================================================
insert into public.profile_presets (profile_id, name, config, created_by_role)
select
  ps.profile_id,
  coalesce(nullif(trim(ps.value->>'preset_label'), ''), 'My Preset'),
  ps.value - 'preset_label',
  'parent'
from public.profile_settings ps
where ps.key = 'parent_config'
on conflict do nothing;

-- ============================================================
-- 4. Convert active_preset ('parent'|'clinic') → active_preset_id (uuid)
--    Key is renamed to 'active_preset_id' going forward.
-- ============================================================
with resolved as (
  select
    ps.profile_id,
    (
      select pp.id::text
      from public.profile_presets pp
      where pp.profile_id = ps.profile_id
        and pp.created_by_role = trim(both '"' from ps.value::text)
      order by pp.created_at
      limit 1
    ) as preset_id
  from public.profile_settings ps
  where ps.key in ('active_preset', 'active_preset_id')
)
update public.profile_settings ps
set
  key   = 'active_preset_id',
  value = to_jsonb(r.preset_id)
from resolved r
where ps.profile_id = r.profile_id
  and ps.key in ('active_preset', 'active_preset_id')
  and r.preset_id is not null;

-- ============================================================
-- 5. get_presets
--    Returns every preset for a patient profile with an is_active
--    flag. Used by both apps to render the preset list / picker.
-- ============================================================
create or replace function public.get_presets(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_active_id uuid;
begin
  select trim(both '"' from value::text)::uuid into v_active_id
  from public.profile_settings
  where profile_id = p_profile_id
    and key        = 'active_preset_id';

  -- If nothing is marked active, default to the first preset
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
          'is_active',       pp.id = v_active_id,
          'created_at',      pp.created_at,
          'updated_at',      pp.updated_at
        )
        order by pp.created_by_role, pp.created_at
      )
      from public.profile_presets pp
      where pp.profile_id = p_profile_id
    ),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 6. get_active_preset_config
--    Returns only the config blob of the currently active preset.
--    Used by the game app at play time.
-- ============================================================
create or replace function public.get_active_preset_config(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_active_id uuid;
  v_config    jsonb;
begin
  select trim(both '"' from value::text)::uuid into v_active_id
  from public.profile_settings
  where profile_id = p_profile_id
    and key        = 'active_preset_id';

  -- Fall back to first preset when nothing is explicitly active
  if v_active_id is null then
    select id into v_active_id
    from public.profile_presets
    where profile_id = p_profile_id
    order by created_at
    limit 1;
  end if;

  if v_active_id is null then return null; end if;

  select config into v_config
  from public.profile_presets
  where id = v_active_id and profile_id = p_profile_id;

  return v_config;
end;
$$;

-- ============================================================
-- 7. set_active_preset_id
--    Both the parent handler and clinic therapist can call this.
-- ============================================================
create or replace function public.set_active_preset_id(
  p_profile_id uuid,
  p_preset_id  uuid
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- Verify the preset belongs to this profile
  if not exists (
    select 1 from public.profile_presets
    where id = p_preset_id and profile_id = p_profile_id
  ) then
    raise exception 'Preset not found for this profile';
  end if;

  -- Authorize: handler or clinic therapist
  if not exists (
    select 1 from public.profiles p
    where p.id = p_profile_id
      and (
        p.handler_id in (select id from public.profiles where user_id = auth.uid())
        or (
          p.clinic_id is not null
          and p.clinic_id in (
            select clinic_id from public.profiles
            where user_id = auth.uid()
              and role = 'therapist'
              and clinic_id is not null
          )
        )
      )
  ) then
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

-- ============================================================
-- 8. create_preset
--    Role is inferred from the caller's relationship to the patient.
-- ============================================================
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
  if exists (
    select 1 from public.profiles
    where id = p_profile_id
      and handler_id in (select id from public.profiles where user_id = auth.uid())
  ) then
    v_role := 'parent';
  elsif exists (
    select 1 from public.profiles p
    where p.id = p_profile_id
      and p.clinic_id is not null
      and p.clinic_id in (
        select clinic_id from public.profiles
        where user_id = auth.uid()
          and role = 'therapist'
          and clinic_id is not null
      )
  ) then
    v_role := 'clinic';
  else
    raise exception 'Access denied';
  end if;

  insert into public.profile_presets (profile_id, name, config, created_by_role)
  values (p_profile_id, p_name, p_config, v_role)
  returning * into v_preset;

  return row_to_json(v_preset);
end;
$$;

-- ============================================================
-- 9. update_preset
--    Only the same role that created the preset can edit it.
-- ============================================================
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

  if exists (
    select 1 from public.profiles
    where id = v_preset.profile_id
      and handler_id in (select id from public.profiles where user_id = auth.uid())
  ) then
    v_caller_role := 'parent';
  elsif exists (
    select 1 from public.profiles p
    where p.id = v_preset.profile_id
      and p.clinic_id is not null
      and p.clinic_id in (
        select clinic_id from public.profiles
        where user_id = auth.uid()
          and role = 'therapist'
          and clinic_id is not null
      )
  ) then
    v_caller_role := 'clinic';
  else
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

-- ============================================================
-- 10. delete_preset
--     Same ownership rule as update_preset.
-- ============================================================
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

  if exists (
    select 1 from public.profiles
    where id = v_preset.profile_id
      and handler_id in (select id from public.profiles where user_id = auth.uid())
  ) then
    v_caller_role := 'parent';
  elsif exists (
    select 1 from public.profiles p
    where p.id = v_preset.profile_id
      and p.clinic_id is not null
      and p.clinic_id in (
        select clinic_id from public.profiles
        where user_id = auth.uid()
          and role = 'therapist'
          and clinic_id is not null
      )
  ) then
    v_caller_role := 'clinic';
  else
    raise exception 'Access denied';
  end if;

  if v_caller_role <> v_preset.created_by_role then
    raise exception 'You can only delete presets you created';
  end if;

  delete from public.profile_presets where id = p_preset_id;
end;
$$;
