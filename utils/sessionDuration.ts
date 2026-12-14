/**
 * Session Log duration display.
 * duration_seconds is only set by finalize_game_session — live progress never
 * writes it, so null means the session never closed cleanly.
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
    /** Estimated length from last event when ended_at is still null. */
    fallbackSeconds?: number | null;
  } = {},
): { text: string; incomplete: boolean } {
  // Prefer stored duration when finalize_game_session ran.
  if (durationSeconds != null) {
    return { text: formatSeconds(durationSeconds), incomplete: false };
  }

  // No duration_seconds ⇒ session never closed (live progress does not set it).
  if (options.fallbackSeconds != null && options.fallbackSeconds > 0) {
    return {
      text: `incomplete (~${formatSeconds(options.fallbackSeconds)})`,
      incomplete: true,
    };
  }

  return { text: 'incomplete', incomplete: true };
}
