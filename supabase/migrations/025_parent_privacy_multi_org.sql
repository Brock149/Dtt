-- Migration 025: Parent privacy lockdown + multi-org + home-only kids
--
-- Brock / HIPAA (2026-12-17):
--   1) Parents see ONLY kids they own (handler). Never every kid in the org.
--   2) No parent self-claim / "Take ownership" of clinic kids.
--   3) Clinic grants / transfers ownership to a parent account.
--   4) Parent-created kids default HOME ONLY (no auto org stamp / share).
--   5) Adults (and kids via shares) can belong to MULTIPLE orgs.
--   6) Presets carry clinic_id so UI can label by org name, not "Clinic presets".
--   7) create_preset Access denied fixed for real parent-owned kids.
--
-- Apply on Brock149's Project (ref ezuqimfzgrcmyphngezn) AFTER 023/024.
-- Safe to re-run: if-not-exists / create-or-replace throughout.

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception
      'Migration 025 stopped: public.profiles is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
  if to_regclass('public.clinics') is null then
    raise exception
      'Migration 025 stopped: public.clinics is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
end;
$$;

-- ============================================================
-- 1. Multi-org memberships (adults can join school + clinic + tutor)
-- ============================================================
create table if not exists public.profile_org_memberships (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  clinic_id   uuid not null references public.clinics(id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (profile_id, clinic_id)
);

create index if not exists idx_profile_org_memberships_clinic
  on public.profile_org_memberships(clinic_id);

alter table public.profile_org_memberships enable row level security;

drop policy if exists "Members read own org memberships" on public.profile_org_memberships;
create policy "Members read own org memberships"
  on public.profile_org_memberships for select
  using (
    profile_id in (select id from public.profiles where user_id = auth.uid())
  );

-- Backfill from legacy single clinic_id stamp
insert into public.profile_org_memberships (profile_id, clinic_id)
select p.id, p.clinic_id
from public.profiles p
where p.clinic_id is not null
  and p.role in ('parent', 'therapist')
on conflict (profile_id, clinic_id) do nothing;

-- ============================================================
-- 2. Preset org stamp (label sections by real org name)
-- ============================================================
alter table public.profile_presets
  add column if not exists clinic_id uuid references public.clinics(id) on delete set null;

create index if not exists idx_profile_presets_clinic
  on public.profile_presets(clinic_id);

-- Best-effort backfill: clinic-role presets → patient's current clinic_id
update public.profile_presets pp
set clinic_id = p.clinic_id
from public.profiles p
where pp.profile_id = p.id
  and pp.created_by_role = 'clinic'
  and pp.clinic_id is null
  and p.clinic_id is not null;

-- ============================================================
-- 3. Helpers
-- ============================================================
create or replace function public.ensure_org_membership(
  p_profile_id uuid,
  p_clinic_id  uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_profile_id is null or p_clinic_id is null then
    return;
  end if;
  insert into public.profile_org_memberships (profile_id, clinic_id)
  values (p_profile_id, p_clinic_id)
  on conflict (profile_id, clinic_id) do nothing;
end;
$$;

create or replace function public.caller_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct m.clinic_id
  from public.profile_org_memberships m
  join public.profiles p on p.id = m.profile_id
  where p.user_id = auth.uid()
  union
  select p.clinic_id
  from public.profiles p
  where p.user_id = auth.uid()
    and p.clinic_id is not null;
$$;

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

-- Effective share: owners always 'all'. Org staff use memberships + share rows.
create or replace function public.caller_share_scope_for_patient(p_patient_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_scope text;
  v_clinic_id uuid;
begin
  if public.caller_is_patient_owner(p_patient_id) then
    return 'all';
  end if;

  -- Prefer an explicit share for any org the caller belongs to
  select s.share_scope, s.clinic_id
    into v_scope, v_clinic_id
  from public.patient_org_shares s
  where s.patient_id = p_patient_id
    and s.clinic_id in (select public.caller_org_ids())
    and s.share_scope <> 'none'
  order by case s.share_scope when 'all' then 0 when 'org_only' then 1 else 2 end
  limit 1;

  if found then
    return v_scope;
  end if;

  -- Legacy: patient still stamped with an org the caller is in, no share row yet
  if exists (
    select 1 from public.profiles p
    where p.id = p_patient_id
      and p.clinic_id in (select public.caller_org_ids())
  ) then
    return 'all';
  end if;

  return 'none';
end;
$$;

-- ============================================================
-- 4. Create patient: parents → HOME ONLY; therapists → their org
-- ============================================================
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

  -- Parent-created kids stay home-only until the parent shares them with an org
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

  return row_to_json(v_profile);
end;
$$;

-- ============================================================
-- 5. Client list: parents = own kids only; therapists = caseload + shared
-- ============================================================
create or replace function public.get_clinic_and_handler_patients(p_handler_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_handler profiles%rowtype;
begin
  select * into v_handler
  from profiles
  where id = p_handler_id and user_id = auth.uid();

  if not found then
    raise exception 'Handler profile not found';
  end if;

  -- HIPAA: parents never browse the whole org roster
  if v_handler.role = 'parent' then
    return coalesce(
      (
        select json_agg(p order by p.name)
        from profiles p
        where p.role = 'patient'
          and p.handler_id = p_handler_id
      ),
      '[]'::json
    );
  end if;

  -- Therapists: kids they handle + kids shared with any of their orgs
  return coalesce(
    (
      select json_agg(p order by p.name)
      from profiles p
      where p.role = 'patient'
        and (
          p.handler_id = p_handler_id
          or exists (
            select 1
            from public.patient_org_shares s
            where s.patient_id = p.id
              and s.clinic_id in (select public.caller_org_ids())
              and s.share_scope <> 'none'
          )
          or (
            p.clinic_id in (select public.caller_org_ids())
            and not exists (
              select 1 from public.patient_org_shares s
              where s.patient_id = p.id
                and s.clinic_id = p.clinic_id
                and s.share_scope = 'none'
            )
          )
        )
    ),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 6. Join / leave / create org — multi-org, no parent kid auto-add
-- ============================================================
create or replace function public.create_clinic(p_name text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic  clinics%rowtype;
  v_code    text;
  v_chars   text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_profile profiles%rowtype;
begin
  v_code := '';
  for i in 1..6 loop
    v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
  end loop;

  insert into clinics (name, code, owner_id)
  values (p_name, v_code, auth.uid())
  returning * into v_clinic;

  -- Link caller's admin profile(s) and membership
  for v_profile in
    select * from profiles
    where user_id = auth.uid()
      and role in ('parent', 'therapist')
  loop
    perform public.ensure_org_membership(v_profile.id, v_clinic.id);
    update profiles
    set clinic_id = v_clinic.id, updated_at = now()
    where id = v_profile.id;
  end loop;

  return row_to_json(v_clinic);
end;
$$;

create or replace function public.join_clinic(p_code text, p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic  clinics%rowtype;
  v_handler profiles%rowtype;
  r         record;
begin
  select * into v_clinic from clinics where code = upper(p_code);
  if not found then
    raise exception 'Clinic not found';
  end if;

  select * into v_handler
  from profiles
  where id = p_profile_id and user_id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;

  -- Add membership (multi-org). Keep prior memberships.
  perform public.ensure_org_membership(p_profile_id, v_clinic.id);

  -- Legacy primary stamp = most recently joined (UI still reads clinic_id)
  update profiles
  set clinic_id = v_clinic.id, updated_at = now()
  where id = p_profile_id;

  -- Therapists: keep caseload visible in this org
  -- Parents: kids stay HOME ONLY — parent must share each child explicitly
  if v_handler.role = 'therapist' then
    update profiles
    set clinic_id = v_clinic.id, updated_at = now()
    where handler_id = p_profile_id
      and role = 'patient';

    for r in
      select id from profiles
      where handler_id = p_profile_id and role = 'patient'
    loop
      perform public.ensure_patient_org_share(r.id, v_clinic.id, 'all');
    end loop;
  end if;

  return row_to_json(v_clinic);
end;
$$;

create or replace function public.leave_organization(
  p_profile_id uuid,
  p_clinic_id  uuid default null
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile   profiles%rowtype;
  v_leave_id  uuid;
  v_next      uuid;
begin
  select * into v_profile
  from profiles
  where id = p_profile_id and user_id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;

  v_leave_id := coalesce(p_clinic_id, v_profile.clinic_id);
  if v_leave_id is null then
    raise exception 'Not in an organization';
  end if;

  delete from public.profile_org_memberships
  where profile_id = p_profile_id
    and clinic_id = v_leave_id;

  -- Parent-owned kids: remove share with this org only (history stays)
  if v_profile.role = 'parent' then
    delete from public.patient_org_shares
    where clinic_id = v_leave_id
      and patient_id in (
        select id from profiles where handler_id = p_profile_id and role = 'patient'
      );
  end if;

  -- Therapist caseload: clear stamp / share only when leaving that org
  if v_profile.role = 'therapist' then
    update profiles
    set clinic_id = null, updated_at = now()
    where handler_id = p_profile_id
      and role = 'patient'
      and clinic_id = v_leave_id;

    delete from public.patient_org_shares
    where clinic_id = v_leave_id
      and patient_id in (
        select id from profiles where handler_id = p_profile_id and role = 'patient'
      );
  end if;

  -- Repoint legacy clinic_id to another membership, or null
  select clinic_id into v_next
  from public.profile_org_memberships
  where profile_id = p_profile_id
  order by joined_at desc
  limit 1;

  update profiles
  set clinic_id = v_next, updated_at = now()
  where id = p_profile_id;

  select * into v_profile from profiles where id = p_profile_id;
  return row_to_json(v_profile);
end;
$$;

create or replace function public.list_my_organizations(p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from profiles where id = p_profile_id and user_id = auth.uid()
  ) then
    raise exception 'Profile not found';
  end if;

  return coalesce(
    (
      select json_agg(row_to_json(r) order by r.name)
      from (
        select
          c.id,
          c.name,
          c.code,
          c.owner_id,
          c.created_at,
          m.joined_at,
          (p.clinic_id = c.id) as is_primary
        from public.profile_org_memberships m
        join public.clinics c on c.id = m.clinic_id
        join public.profiles p on p.id = m.profile_id
        where m.profile_id = p_profile_id
      ) r
    ),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 7. Ownership: disable self-claim; clinic grants to parent
-- ============================================================
create or replace function public.claim_patient_ownership(p_patient_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception
    'Parents cannot take ownership of a child themselves. Ask the clinic or school to transfer this child to your account.';
end;
$$;

create or replace function public.grant_patient_ownership(
  p_patient_id         uuid,
  p_new_parent_id      uuid
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient     profiles%rowtype;
  v_caller      profiles%rowtype;
  v_new_parent  profiles%rowtype;
  v_clinic_id   uuid;
begin
  select * into v_caller
  from profiles
  where user_id = auth.uid()
    and role in ('parent', 'therapist')
  order by case when role = 'therapist' then 0 else 1 end, created_at
  limit 1;

  if not found then
    raise exception 'No admin profile on this account';
  end if;

  select * into v_patient
  from profiles
  where id = p_patient_id and role = 'patient';

  if not found then
    raise exception 'Child not found';
  end if;

  -- Only current handler (or same auth on the patient) may grant
  if not (
    v_patient.handler_id = v_caller.id
    or v_patient.user_id = auth.uid()
    or exists (
      select 1 from profiles h
      where h.id = v_patient.handler_id and h.user_id = auth.uid()
    )
  ) then
    raise exception 'Only the clinic or person who currently owns this child can transfer them';
  end if;

  select * into v_new_parent
  from profiles
  where id = p_new_parent_id and role = 'parent';

  if not found then
    raise exception 'That parent account was not found';
  end if;

  -- Parent must share an org with this child (or with the caller)
  v_clinic_id := v_patient.clinic_id;
  if v_clinic_id is null then
    select m.clinic_id into v_clinic_id
    from public.profile_org_memberships m
    where m.profile_id = v_caller.id
      and m.clinic_id in (
        select clinic_id from public.profile_org_memberships where profile_id = p_new_parent_id
      )
    limit 1;
  end if;

  if v_clinic_id is null
     or not exists (
       select 1 from public.profile_org_memberships
       where profile_id = p_new_parent_id and clinic_id = v_clinic_id
     )
  then
    raise exception 'The parent must join this organization before you can transfer the child';
  end if;

  update profiles
  set
    handler_id = v_new_parent.id,
    user_id    = v_new_parent.user_id,
    -- Home vault: clear primary stamp; org access via share row
    clinic_id  = null,
    updated_at = now()
  where id = p_patient_id
  returning * into v_patient;

  perform public.ensure_patient_org_share(v_patient.id, v_clinic_id, 'all');

  return row_to_json(v_patient);
end;
$$;

create or replace function public.transfer_patient_ownership(
  p_patient_id      uuid,
  p_new_handler_id  uuid
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new profiles%rowtype;
begin
  select * into v_new from profiles where id = p_new_handler_id;
  if not found then
    raise exception 'New owner profile not found';
  end if;

  if v_new.role = 'parent' then
    return public.grant_patient_ownership(p_patient_id, p_new_handler_id);
  end if;

  -- Therapist-to-therapist handoff inside an org
  if not exists (
    select 1 from profiles p
    where p.id = p_patient_id
      and (
        p.handler_id in (select id from profiles where user_id = auth.uid())
        or p.user_id = auth.uid()
      )
  ) then
    raise exception 'Only the current owner can transfer this child';
  end if;

  update profiles
  set
    handler_id = v_new.id,
    user_id    = v_new.user_id,
    clinic_id  = coalesce(
      (select clinic_id from profiles where id = p_patient_id),
      v_new.clinic_id
    ),
    updated_at = now()
  where id = p_patient_id
  returning * into v_new;

  return row_to_json(v_new);
end;
$$;

-- Parents in the caller's orgs (for clinic "Transfer to parent" picker)
create or replace function public.list_org_parents_for_transfer(p_patient_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient profiles%rowtype;
begin
  select * into v_patient from profiles where id = p_patient_id and role = 'patient';
  if not found then
    raise exception 'Child not found';
  end if;

  if not (
    v_patient.handler_id in (select id from profiles where user_id = auth.uid())
    or v_patient.user_id = auth.uid()
  ) then
    raise exception 'Access denied';
  end if;

  return coalesce(
    (
      select json_agg(row_to_json(r) order by r.name)
      from (
        select distinct p.id, p.name, p.user_id, p.role
        from profiles p
        join public.profile_org_memberships m on m.profile_id = p.id
        where p.role = 'parent'
          and m.clinic_id in (select public.caller_org_ids())
          and p.id <> coalesce(v_patient.handler_id, '00000000-0000-0000-0000-000000000000'::uuid)
      ) r
    ),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 8. Sharing: parent can list orgs they belong to + set share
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
       select 1 from public.patient_org_shares s
       where s.patient_id = p_patient_id
         and s.clinic_id in (select public.caller_org_ids())
     )
     and not exists (
       select 1 from profiles p
       where p.id = p_patient_id
         and p.clinic_id in (select public.caller_org_ids())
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

  if not exists (
    select 1 from public.profiles
    where id = p_patient_id
      and handler_id in (select id from public.profiles where user_id = auth.uid())
  ) then
    raise exception 'Only the parent who owns this child can change sharing';
  end if;

  -- Parent must belong to that org to share with it
  if not exists (
    select 1 from public.profile_org_memberships m
    join public.profiles p on p.id = m.profile_id
    where p.user_id = auth.uid()
      and m.clinic_id = p_clinic_id
  ) then
    raise exception 'Join that organization before sharing this child with it';
  end if;

  insert into public.patient_org_shares (patient_id, clinic_id, share_scope, updated_at)
  values (p_patient_id, p_clinic_id, p_scope, now())
  on conflict (patient_id, clinic_id) do update
    set share_scope = excluded.share_scope,
        updated_at  = now()
  returning * into v_row;

  -- Keep legacy stamp in sync when actively sharing (not when hiding)
  if p_scope <> 'none' then
    update profiles
    set clinic_id = coalesce(clinic_id, p_clinic_id), updated_at = now()
    where id = p_patient_id and clinic_id is null;
  end if;

  return row_to_json(v_row);
end;
$$;

-- ============================================================
-- 9. Presets: access for owners; stamp clinic_id; return org name
-- ============================================================
create or replace function public.preset_role_for_caller(p_profile_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Parent who owns the child → home preset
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

  -- Therapist who owns the child, or has org access via membership/share
  if exists (
    select 1
    from public.profiles patient
    join public.profiles caller
      on caller.user_id = auth.uid()
     and caller.role = 'therapist'
    where patient.id = p_profile_id
      and (
        patient.handler_id = caller.id
        or exists (
          select 1 from public.patient_org_shares s
          where s.patient_id = patient.id
            and s.clinic_id in (select public.caller_org_ids())
            and s.share_scope <> 'none'
        )
        or patient.clinic_id in (select public.caller_org_ids())
      )
  ) then
    return 'clinic';
  end if;

  return null;
end;
$$;

revoke all on function public.preset_role_for_caller(uuid) from public, anon, authenticated;

create or replace function public.create_preset(
  p_profile_id uuid,
  p_name       text,
  p_config     jsonb
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role      text;
  v_clinic_id uuid;
  v_preset    public.profile_presets%rowtype;
begin
  v_role := public.preset_role_for_caller(p_profile_id);
  if v_role is null then
    raise exception 'Access denied';
  end if;

  if v_role = 'clinic' then
    select clinic_id into v_clinic_id
    from profiles
    where user_id = auth.uid() and role = 'therapist'
    order by created_at
    limit 1;

    if v_clinic_id is null then
      select org_id into v_clinic_id
      from public.caller_org_ids() as org_id
      limit 1;
    end if;
  else
    v_clinic_id := null;
  end if;

  insert into public.profile_presets (profile_id, name, config, created_by_role, clinic_id)
  values (p_profile_id, p_name, p_config, v_role, v_clinic_id)
  returning * into v_preset;

  return row_to_json(v_preset);
end;
$$;

create or replace function public.get_presets(p_profile_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_id uuid;
begin
  -- Owner or shared org staff may list
  if not public.caller_is_patient_owner(p_profile_id)
     and public.caller_share_scope_for_patient(p_profile_id) = 'none'
  then
    raise exception 'Access denied';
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
