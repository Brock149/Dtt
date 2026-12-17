-- Migration 026: Parents must not read the org-wide patient roster via RLS
--
-- Policy "Therapists view clinic profiles" (005) allowed ANY member with a
-- clinic_id — including parents — to SELECT every profile stamped with that
-- clinic. Combined with the Organization members query, that leaked other
-- families' kids. HIPAA: parents only see kids they own (handler).
--
-- Apply after 025 on Brock149's Project (ezuqimfzgrcmyphngezn).

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception
      'Migration 026 stopped: public.profiles is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn).';
  end if;
end;
$$;

-- Multi-org aware clinic ids for the signed-in user
create or replace function public.get_my_clinic_ids()
returns setof uuid
language sql
security definer
set search_path = public
as $$
  select distinct clinic_id
  from public.profiles
  where user_id = auth.uid()
    and clinic_id is not null
  union
  select distinct m.clinic_id
  from public.profile_org_memberships m
  join public.profiles p on p.id = m.profile_id
  where p.user_id = auth.uid();
$$;

-- True when the caller has a therapist profile (clinic staff)
create or replace function public.caller_is_therapist()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role = 'therapist'
  );
$$;

drop policy if exists "Therapists view clinic profiles" on public.profiles;
create policy "Therapists view clinic profiles"
  on public.profiles for select
  using (
    public.caller_is_therapist()
    and clinic_id in (select public.get_my_clinic_ids())
  );

-- Parents can still read adult org members (for join context) without seeing patients
drop policy if exists "Parents view org adult members" on public.profiles;
create policy "Parents view org adult members"
  on public.profiles for select
  using (
    role in ('parent', 'therapist')
    and clinic_id in (select public.get_my_clinic_ids())
  );

-- Clinic session/event visibility: therapists only (parents use handler policies + RPCs)
drop policy if exists "Therapists view clinic sessions" on public.game_sessions;
create policy "Therapists view clinic sessions"
  on public.game_sessions for select
  using (
    public.caller_is_therapist()
    and profile_id in (
      select id from public.profiles
      where clinic_id in (select public.get_my_clinic_ids())
         or id in (
           select s.patient_id from public.patient_org_shares s
           where s.clinic_id in (select public.get_my_clinic_ids())
             and s.share_scope <> 'none'
         )
    )
  );

drop policy if exists "Therapists view clinic events" on public.session_events;
create policy "Therapists view clinic events"
  on public.session_events for select
  using (
    public.caller_is_therapist()
    and session_id in (
      select gs.id from public.game_sessions gs
      where gs.profile_id in (
        select id from public.profiles
        where clinic_id in (select public.get_my_clinic_ids())
           or id in (
             select s.patient_id from public.patient_org_shares s
             where s.clinic_id in (select public.get_my_clinic_ids())
               and s.share_scope <> 'none'
           )
      )
    )
  );
