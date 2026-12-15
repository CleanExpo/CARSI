/**
 * Industry-calendar exclusion guard.
 *
 * Hard rule (founder directive 2026-07-09): COACH8 must NEVER appear anywhere in the events,
 * the calendar, or as evidence. This is the single chokepoint that enforces it regardless of
 * what the backend returns — every event list rendered on the calendar passes through
 * `filterExcludedEvents` first.
 */

import brandExclusions from '../../../data/brand-exclusions.json';

/** Rival business names, from the one owned list (founder rule: CARSI names no other training business). */
export const EXCLUDED_NAMES: readonly string[] = brandExclusions.rivals.map((r) => r.name);

const RIVAL_PATTERNS: readonly RegExp[] = brandExclusions.rivals.map((r) => new RegExp(r.pattern, r.flags));

type ExcludableEvent = {
  title?: string | null;
  organiser_name?: string | null;
  event_url?: string | null;
  location_name?: string | null;
  description?: string | null;
};

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * True if any one displayed field names a rival business. Each field is checked on its own, with
 * the same patterns the course-content guards use, so two fields cannot combine into a name.
 */
export function isExcludedEvent(event: ExcludableEvent): boolean {
  const fields = [event.title, event.organiser_name, event.location_name, event.description, event.event_url];
  if (event.event_url) fields.push(decoded(event.event_url));
  return fields.some((f) => !!f && RIVAL_PATTERNS.some((re) => re.test(f)));
}

/** Remove every excluded event from a list. */
export function filterExcludedEvents<T extends ExcludableEvent>(events: T[]): T[] {
  return events.filter((e) => !isExcludedEvent(e));
}
