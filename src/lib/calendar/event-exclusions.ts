/**
 * Industry-calendar exclusion guard.
 *
 * Founder rule (2026-07-09 for COACH8, widened 2026-12-15): no other training business appears
 * anywhere in the events or the calendar. This is the single chokepoint that enforces it
 * regardless of what the backend returns: the event list, the event page (with its title and
 * search metadata) and the course cards all ask `isExcludedEvent`.
 */
import { RIVALS, rivalsNamedIn } from '@/lib/brand-exclusions';

/** Rival business names, from the one owned list (founder rule: CARSI names no other training business). */
export const EXCLUDED_NAMES: readonly string[] = RIVALS.map((r) => r.name);

/** Every text anywhere in a record, each on its own. */
function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(textsIn);
}

/**
 * True if any one text in the record names a rival business. The whole record is read, not a list
 * of fields, so a field the page starts to show later is already covered. Each text is checked on
 * its own, so two fields cannot combine into a name.
 */
export function isExcludedEvent(event: object): boolean {
  return textsIn(event).some((text) => rivalsNamedIn(text).length > 0);
}

/** Remove every excluded event from a list. */
export function filterExcludedEvents<T extends object>(events: T[]): T[] {
  return events.filter((e) => !isExcludedEvent(e));
}
