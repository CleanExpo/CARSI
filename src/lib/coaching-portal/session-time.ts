/** When a coaching session is, in words. One owner for the portal, the admin and the emails. */

export type SessionTimes = { scheduledAt: Date | string; durationMinutes: number };

/** Emails and the server's first render cannot know the reader's zone, so they name this one. */
export const COACHING_EMAIL_TIME_ZONE = 'Australia/Sydney';

/**
 * `dateStyle` cannot be combined with `timeZoneName` (Intl throws), so the parts are spelled out.
 * Without `timeZone` this is the reader's own zone, and the zone is always shown.
 */
export function formatSessionTime(at: Date | string, timeZone?: string): string {
  return new Date(at).toLocaleString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    ...(timeZone ? { timeZone } : {}),
  });
}

export function sessionEndsAt(s: SessionTimes): number {
  return new Date(s.scheduledAt).getTime() + s.durationMinutes * 60_000;
}

/** The next session: the earliest one still scheduled that has not finished yet. */
export function pickUpcomingSession<T extends SessionTimes & { status: string }>(
  sessions: readonly T[],
  now: Date = new Date()
): T | null {
  return (
    sessions
      .filter((s) => s.status === 'scheduled' && sessionEndsAt(s) > now.getTime())
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())[0] ??
    null
  );
}
