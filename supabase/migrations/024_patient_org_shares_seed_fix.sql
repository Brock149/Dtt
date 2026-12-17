-- Migration 024: Re-seed patient_org_shares after a failed / partial 023
--
-- Use when 023 created objects on the correct DTT project but the seed
-- insert failed, or when re-running seed alone is enough.
--
-- Correct project: Brock149's Project — ref ezuqimfzgrcmyphngezn
-- Kids/clients = public.profiles where role = 'patient'
-- (There is no public.patients / public.clients table.)
-- Safe to re-run.

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception
      'Migration 024 stopped: public.profiles is missing. Open Brock149''s Project (ref ezuqimfzgrcmyphngezn), not SecondDatabase.';
  end if;
  if to_regclass('public.patient_org_shares') is null then
    raise exception
      'Migration 024 stopped: public.patient_org_shares is missing. Run the full 023_patient_share_and_ownership.sql first on Brock149''s Project.';
  end if;
end;
$$;

insert into public.patient_org_shares (patient_id, clinic_id, share_scope)
select p.id, p.clinic_id, 'all'
from public.profiles p
where p.role = 'patient'
  and p.clinic_id is not null
on conflict (patient_id, clinic_id) do nothing;
