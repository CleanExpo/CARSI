import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import { mayBeOptional } from '@/lib/lms/interactive-experience-registry';
import { WATCH_LISTEN_ON_HOLD } from '@/lib/lms/interactive-lesson-ids';
import { parseLessonMedia } from '@/lib/lms/lesson-media';
import {
  isInteractiveLessonResource,
  isLessonMedia,
  type LessonResource,
} from '@/lib/lms/lesson-resources';

import ppeLessons from './ppe-lessons.json';

interface WatchListenLesson {
  lessonId: string;
  experienceId: string;
  practiceLabel: string;
  media: unknown;
}

/** Courses whose lessons carry a short video, a spoken version and a job scenario. */
const WATCH_LISTEN_COURSES: Record<string, readonly WatchListenLesson[]> = {
  'introduction-to-using-personal-protective-equipment': ppeLessons,
};

/**
 * Adds a lesson's video, audio and scenario without changing the stored lesson.
 * The scenario is optional: a learner can mark the lesson complete without it.
 * A held lesson gets none of them, even when the stored lesson carries a copy.
 */
export function appendWatchListen(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[],
  onHold: ReadonlySet<string> = WATCH_LISTEN_ON_HOLD
): LessonResource[] {
  if (!Object.hasOwn(WATCH_LISTEN_COURSES, courseSlug)) return resources;
  const lesson = WATCH_LISTEN_COURSES[courseSlug]?.find((l) => l.lessonId === lessonId);
  if (!lesson) return resources;

  if (onHold.has(lessonId)) {
    return resources.filter(
      (r) =>
        !isLessonMedia(r) && !(isInteractiveLessonResource(r) && mayBeOptional(r.experience.id))
    );
  }

  const out = [...resources];
  if (!out.some(isLessonMedia)) {
    const media = parseLessonMedia(lesson.media);
    if (media) out.push(media);
  }
  if (!out.some((r) => isInteractiveLessonResource(r) && r.experience.id === lesson.experienceId)) {
    const practice = parseInteractiveLessonResource({
      kind: 'interactive',
      label: lesson.practiceLabel,
      experienceId: lesson.experienceId,
      optional: true,
    });
    if (practice) out.push(practice);
  }
  return out;
}
