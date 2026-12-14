-- Count each wrong press by which try it was on that card.
-- 1 = first miss, 2 = wrong again with fewer choices, and so on.
-- Older wrong presses were stored with streak_count 0 and count as a first miss.
-- Run in the Supabase SQL editor after 018_report_by_preset.sql.

create or replace function public.get_miss_tries(
  p_profile_id uuid,
  p_days       int default 30
) returns json
language plpgsql security definer set search_path = public
as $$
begin
  return json_build_object(
    'try1', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and se.event_type = 'incorrect'
        and se.streak_count <= 1
    ),
    'try2', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and se.event_type = 'incorrect'
        and se.streak_count = 2
    ),
    'try3', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and se.event_type = 'incorrect'
        and se.streak_count = 3
    ),
    'try4plus', (
      select count(*)::int
      from session_events se
      join game_sessions gs on gs.id = se.session_id
      where gs.profile_id = p_profile_id
        and gs.started_at >= now() - (p_days || ' days')::interval
        and se.event_type = 'incorrect'
        and se.streak_count >= 4
    ),
    'byCard', coalesce((
      select json_agg(row_to_json(c) order by c.later_misses desc, c.card_label)
      from (
        select
          coalesce(se.card_label, se.card_key, 'Card') as card_label,
          count(*) filter (where se.streak_count <= 1)::int as try1,
          count(*) filter (where se.streak_count = 2)::int as try2,
          count(*) filter (where se.streak_count = 3)::int as try3,
          count(*) filter (where se.streak_count >= 4)::int as try4plus,
          count(*) filter (where se.streak_count >= 2)::int as later_misses
        from session_events se
        join game_sessions gs on gs.id = se.session_id
        where gs.profile_id = p_profile_id
          and gs.started_at >= now() - (p_days || ' days')::interval
          and se.event_type = 'incorrect'
        group by coalesce(se.card_label, se.card_key, 'Card')
        order by later_misses desc, card_label
        limit 12
      ) c
    ), '[]'::json)
  );
end;
$$;
