import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import { parseLessonMedia } from '@/lib/lms/lesson-media';
import type { LessonResource } from '@/lib/lms/lesson-resources';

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
 * Lessons whose video and audio are held back; their scenario stays.
 * PPE lesson 1 is held until its advice on smelling a chemical is re-recorded.
 */
const MEDIA_ON_HOLD: ReadonlySet<string> = new Set(['43f53d14-9c32-42aa-836f-f5faf4cf4752']);

/**
 * Adds a lesson's video, audio and scenario without changing the stored lesson.
 * The scenario is optional: a learner can mark the lesson complete without it.
 */
export function appendWatchListen(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[]
): LessonResource[] {
  const lesson = WATCH_LISTEN_COURSES[courseSlug]?.find((l) => l.lessonId === lessonId);
  if (!lesson) return resources;

  const onHold = MEDIA_ON_HOLD.has(lessonId);
  const out = onHold ? resources.filter((r) => r.kind !== 'lesson-media') : [...resources];
  if (!onHold && !out.some((r) => r.kind === 'lesson-media')) {
    const media = parseLessonMedia(lesson.media);
    if (media) out.push(media);
  }
  if (!out.some((r) => r.kind === 'interactive')) {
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
