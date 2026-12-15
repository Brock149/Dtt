-- Migration 022: Allow Party Present telemetry event type
--
-- present_open is logged when a child opens (or skips) a Party Present.
-- Without this, inserts fail check session_events_event_type_check and
-- stay queued locally forever.
--
-- Run in Supabase SQL Editor after 021 (or any prior migration). Safe to re-run.

do $$
declare
  r record;
begin
  for r in
    select conname
    from   pg_constraint
    where  conrelid = 'public.session_events'::regclass
      and  contype  = 'c'
      and  pg_get_constraintdef(oid) like '%event_type%'
  loop
    execute format('alter table public.session_events drop constraint %I', r.conname);
  end loop;
end;
$$;

alter table public.session_events
  add constraint session_events_event_type_check
  check (event_type in (
    'correct',
    'incorrect',
    'fade',
    'skip',
    'correct_after_error',
    'present_open'
  ));
