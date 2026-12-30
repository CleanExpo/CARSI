/**
 * Keys that stay on the server: private delivery review evidence, and the marketing trailer's
 * address, which only the course page may show and only once its wording has been reviewed.
 */
const PRIVATE_KEYS = new Set(['shortCourseDelivery', 'introVideoUrl']);

export function projectLearnerCourseMeta(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !PRIVATE_KEYS.has(key)));
}
