-- Migration 012: Track all cards — built-in themes AND custom datasets
--
-- Previously, session_events.card_id was a UUID FK to the cards table.
-- Built-in theme cards (Apple, Pizza, Dog, etc.) have short non-UUID IDs,
-- so card_id was stored as null for them and they never appeared in any report.
--
-- Fix: add two plain-text columns that are ALWAYS populated regardless of
-- whether the card comes from a custom dataset or a built-in theme:
--
--   card_key   – the raw card ID string (UUID for custom, short string for built-in)
--   card_label – the human-readable name (e.g. "Pizza", "Dundee")
--
-- Also fixes the stimulus-card semantics for incorrect events:
-- all events (correct, correct_after_error, incorrect) now record the
-- STIMULUS card (the draw-pile card being matched), not the wrong response
-- card that was pressed. This matches ABA DTT reporting conventions.
--
-- Run in Supabase SQL Editor after 011_fix_card_accuracy.sql.

-- ============================================================
-- 1. Add card_key and card_label columns to session_events
-- ============================================================

alter table public.session_events
  add column if not exists card_key   text,
  add column if not exists card_label text;

create index if not exists idx_events_card_key on public.session_events (card_key);

-- 2. Backfill card_key from existing card_id (custom dataset rows only)
update public.session_events
   set card_key = card_id::text
 where card_id is not null
   and card_key is null;

-- ============================================================
-- 3. Update record_session_event
--    New parameter: p_card_label text (default null)
--    card_key is always stored; card_id UUID FK only when applicable.
-- ============================================================

create or replace function public.record_session_event(
  p_session_id       uuid,
  p_event_type       text,
  p_card_id          text    default null,
  p_response_time_ms int     default null,
  p_streak_count     int     default 0,
  p_timestamp_ms     bigint  default 0,
  p_card_label       text    default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uuid uuid;
begin
  -- Resolve UUID FK only for properly-formed UUIDs (custom dataset cards)
  v_uuid := case
    when p_card_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then p_card_id::uuid
    else null
  end;

  insert into session_events (
    session_id, event_type,
    card_id,   -- UUID FK (null for built-in cards — still useful for dataset joins)
    card_key,  -- raw string ID (always populated)
    card_label,-- human-readable name (always populated)
    response_time_ms, streak_count, timestamp_ms
  ) values (
    p_session_id, p_event_type,
    v_uuid,
    p_card_id,
    p_card_label,
    p_response_time_ms, p_streak_count, p_timestamp_ms
  );
end;
$$;

-- ============================================================
-- 4. Fix get_card_accuracies (game-app Reports tab)
--    Groups by card_key so all card types are included.
--    Label: card_label from the event (built-in) or cards table (custom).
-- ============================================================

create or replace function public.get_card_accuracies(p_profile_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         coalesce(se.card_key, se.card_id::text)                                               as card_id,
         count(case when se.event_type in ('correct', 'correct_after_error') then 1 end)::int  as total,
         count(case when se.event_type = 'correct'             then 1 end)::int                as correct,
         count(case when se.event_type = 'correct_after_error' then 1 end)::int                as incorrect,
         round(
           count(case when se.event_type = 'correct' then 1 end)::numeric /
           nullif(count(case when se.event_type in ('correct', 'correct_after_error') then 1 end), 0) * 100,
           1
         )                                                                                      as accuracy,
         round(
           avg(case when se.event_type in ('correct', 'correct_after_error')
                     and se.response_time_ms > 0 then se.response_time_ms end)::numeric
         )                                                                                      as avg_response_ms
       from session_events se
       join game_sessions gs on gs.id = se.session_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect', 'correct_after_error')
         and coalesce(se.card_key, se.card_id::text) is not null
       group by coalesce(se.card_key, se.card_id::text)
     ) d),
    '[]'::json
  );
end;
$$;

-- ============================================================
-- 5. Fix get_card_accuracy_report (admin-app Reports tab)
--    Groups by card_key. Label: cards table (custom) else card_label (built-in).
--    Dataset: datasets table (custom) else 'Built-in Theme'.
-- ============================================================

create or replace function public.get_card_accuracy_report(
  p_profile_id uuid,
  p_limit      int default 200
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return coalesce(
    (select json_agg(row_to_json(d) order by d.accuracy asc)
     from (
       select
         coalesce(se.card_key, se.card_id::text)                                               as card_id,
         coalesce(c.label,   se.card_label, se.card_key)                                       as card_label,
         coalesce(d.name,    'Built-in Theme')                                                  as dataset_name,
         count(case when se.event_type in ('correct', 'correct_after_error') then 1 end)::int  as total_shown,
         count(case when se.event_type = 'correct'             then 1 end)::int                as correct,
         count(case when se.event_type = 'correct_after_error' then 1 end)::int                as incorrect,
         round(
           count(case when se.event_type = 'correct' then 1 end)::numeric /
           nullif(count(case when se.event_type in ('correct', 'correct_after_error') then 1 end), 0) * 100,
           1
         )                                                                                      as accuracy,
         round(avg(case when se.response_time_ms > 0 then se.response_time_ms end))::int       as avg_response_ms,
         round(avg(case when se.event_type in ('correct', 'correct_after_error')
                         and se.response_time_ms > 0 then se.response_time_ms end))::int       as avg_correct_ms,
         round(avg(case when se.event_type = 'incorrect'
                         and se.response_time_ms > 0 then se.response_time_ms end))::int       as avg_incorrect_ms
       from session_events se
       join game_sessions  gs on gs.id        = se.session_id
       left join cards      c  on c.id         = se.card_id
       left join datasets   d  on d.id         = c.dataset_id
       where gs.profile_id = p_profile_id
         and se.event_type in ('correct', 'incorrect', 'correct_after_error')
         and coalesce(se.card_key, se.card_id::text) is not null
       group by
         coalesce(se.card_key, se.card_id::text),
         coalesce(c.label, se.card_label, se.card_key),
         coalesce(d.name, 'Built-in Theme')
       order by accuracy asc
       limit p_limit
     ) d),
    '[]'::json
  );
end;
$$;
