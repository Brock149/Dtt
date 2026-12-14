/**
 * Session Log duration display (Admin copy — keep in sync with utils/sessionDuration.ts).
 * duration_seconds is only set by finalize_game_session.
 */

export function formatSeconds(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function formatSessionLogDuration(
  durationSeconds: number | null | undefined,
  options: {
    endedAt?: string | null;
    fallbackSeconds?: number | null;
  } = {},
): { text: string; incomplete: boolean } {
  if (durationSeconds != null) {
    return { text: formatSeconds(durationSeconds), incomplete: false };
  }

  if (options.fallbackSeconds != null && options.fallbackSeconds > 0) {
    return {
      text: `incomplete (~${formatSeconds(options.fallbackSeconds)})`,
      incomplete: true,
    };
  }

  return { text: 'incomplete', incomplete: true };
}
