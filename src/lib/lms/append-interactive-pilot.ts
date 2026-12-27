import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import {
  FIRE_SMOKE_ASBESTOS_LESSON_ID,
  INTERACTIVE_PILOT_LESSON_IDS,
  WATER_DAMAGE_HAZARD_LESSON_ID,
} from '@/lib/lms/interactive-lesson-ids';
import { isInteractiveLessonResource, type LessonResource } from '@/lib/lms/lesson-resources';
import { appendWatchListen } from '@/lib/lms/watch-listen';

export {
  FIRE_SMOKE_ASBESTOS_LESSON_ID,
  INTERACTIVE_PILOT_LESSON_IDS,
  WATER_DAMAGE_HAZARD_LESSON_ID,
};

const WATER_PILOT_ATTACH = {
  kind: 'interactive',
  label: 'Interactive job-site experience',
  experienceId: 'water-damage-module-3-pilot',
} as const;

const FIRE_PILOT_ATTACH = {
  kind: 'interactive',
  label: 'Interactive hazard assessment',
  experienceId: 'fire-smoke-module-3-pilot',
} as const;

/** A required scenario that is not this lesson's own neither stands in for it nor adds to it. */
function withoutOtherRequired(resources: LessonResource[], ownId: string): LessonResource[] {
  return resources.filter(
    (r) => !isInteractiveLessonResource(r) || r.optional || r.experience.id === ownId
  );
}

type InteractivePilotAttach = {
  readonly kind: 'interactive';
  readonly label: string;
  readonly experienceId: string;
};

function appendPilotIfNeeded(
  courseSlug: string,
  lessonId: string,
  expectedCourseSlug: string,
  expectedLessonId: string,
  attach: InteractivePilotAttach,
  resources: LessonResource[]
): LessonResource[] {
  if (courseSlug !== expectedCourseSlug) return resources;
  if (lessonId !== expectedLessonId) return resources;
  const kept = withoutOtherRequired(resources, attach.experienceId);
  if (kept.some((r) => isInteractiveLessonResource(r) && r.experience.id === attach.experienceId)) {
    return kept;
  }
  const parsed = parseInteractiveLessonResource(attach);
  if (!parsed) return kept;
  return [...kept, parsed];
}

/**
 * Ensures the water-damage pilot is present on the hazard lesson even before
 * catalog re-import updates stored JSON.
 */
export function appendWaterDamageInteractivePilot(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[]
): LessonResource[] {
  return appendPilotIfNeeded(
    courseSlug,
    lessonId,
    'water-damage-restoration-fundamentals',
    WATER_DAMAGE_HAZARD_LESSON_ID,
    WATER_PILOT_ATTACH,
    resources
  );
}

export function appendFireSmokeInteractivePilot(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[]
): LessonResource[] {
  return appendPilotIfNeeded(
    courseSlug,
    lessonId,
    'fire-smoke-damage-restoration-fundamentals',
    FIRE_SMOKE_ASBESTOS_LESSON_ID,
    FIRE_PILOT_ATTACH,
    resources
  );
}

/** API + completion gate merge: watch-and-listen lessons, water pilot, then fire/smoke pilot. */
export function mergeLessonInteractivePilots(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[]
): LessonResource[] {
  return appendFireSmokeInteractivePilot(
    courseSlug,
    lessonId,
    appendWaterDamageInteractivePilot(
      courseSlug,
      lessonId,
      appendWatchListen(courseSlug, lessonId, resources)
    )
  );
}

export function getPilotLessonIdForCourse(courseSlug: string): string | null {
  if (courseSlug === 'water-damage-restoration-fundamentals') return WATER_DAMAGE_HAZARD_LESSON_ID;
  if (courseSlug === 'fire-smoke-damage-restoration-fundamentals')
    return FIRE_SMOKE_ASBESTOS_LESSON_ID;
  return null;
}
