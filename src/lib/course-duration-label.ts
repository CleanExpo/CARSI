import type { LearningTimeEstimate } from '@/lib/lms/learning-time-estimates';

/**
 * The one place a course's duration gets its unit. Returns null when there is no duration,
 * so callers can choose their own fallback (a stat tile says "Own pace"; a summary line omits it).
 * An estimate wins over the hours, and always says that it is one, as a range of minutes.
 */
export function courseDurationLabel(
  hours: number | string | null | undefined,
  estimate?: LearningTimeEstimate | null
): string | null {
  if (estimate) return `Est. ${estimate.minMinutes} to ${estimate.maxMinutes} min`;
  if (hours === null || hours === undefined || hours === '' || Number(hours) === 0) return null;
  return `${hours}h`;
}

/**
 * ISO 8601 duration for structured data. It holds one value, not a range, so an estimated
 * course gives the longer time: the time a learner should allow.
 */
export function courseDurationIso(course: {
  duration_hours?: string | null;
  duration_estimate?: LearningTimeEstimate | null;
}): string | undefined {
  if (course.duration_estimate) return `PT${course.duration_estimate.maxMinutes}M`;
  return course.duration_hours ? `PT${course.duration_hours}H` : undefined;
}
