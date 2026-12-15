/**
 * Allowed session_events.event_type values (must match DB check constraint).
 * Keep in sync with supabase/migrations/022_present_open_event.sql.
 */
export const SESSION_EVENT_TYPES = [
  'correct',
  'incorrect',
  'fade',
  'skip',
  'correct_after_error',
  'present_open',
] as const;

export type SessionEventType = (typeof SESSION_EVENT_TYPES)[number];

export function isSessionEventType(value: string): value is SessionEventType {
  return (SESSION_EVENT_TYPES as readonly string[]).includes(value);
}
