import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import { WATCH_LISTEN_ON_HOLD } from '@/lib/lms/interactive-lesson-ids';
import { parseLessonMedia, type LessonMediaResource } from '@/lib/lms/lesson-media';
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

const ALL_LESSONS = Object.values(WATCH_LISTEN_COURSES).flat();

const withoutQuery = (path: string) => path.split(/[?#]/)[0]!;

function mediaFiles(media: LessonMediaResource): string[] {
  const { video, audio } = media;
  return [video.src, video.poster, video.captions, audio.src].map(withoutQuery);
}

/** Removes everything on hold, by scenario id and by file, wherever a copy has been stored. */
function removeHeld(resources: LessonResource[], onHold: ReadonlySet<string>): LessonResource[] {
  const held = ALL_LESSONS.filter((l) => onHold.has(l.lessonId));
  const scenarios = new Set(held.map((l) => l.experienceId));
  const files = new Set(
    held.flatMap((l) => {
      const media = parseLessonMedia(l.media);
      return media ? mediaFiles(media) : [];
    })
  );
  return resources.filter((r) => {
    if (isInteractiveLessonResource(r)) return !scenarios.has(r.experience.id);
    if (isLessonMedia(r)) return !mediaFiles(r).some((file) => files.has(file));
    return !(r.url && files.has(withoutQuery(r.url)));
  });
}

/**
 * Adds a lesson's video, audio and scenario without changing the stored lesson.
 * The scenario is optional: a learner can mark the lesson complete without it.
 * Anything on hold is removed first, on every lesson of every course.
 */
export function appendWatchListen(
  courseSlug: string,
  lessonId: string,
  resources: LessonResource[],
  onHold: ReadonlySet<string> = WATCH_LISTEN_ON_HOLD
): LessonResource[] {
  const allowed = removeHeld(resources, onHold);
  if (!Object.hasOwn(WATCH_LISTEN_COURSES, courseSlug)) return allowed;
  const lesson = WATCH_LISTEN_COURSES[courseSlug]?.find((l) => l.lessonId === lessonId);
  if (!lesson) return allowed;
  if (onHold.has(lessonId)) return allowed.filter((r) => !isLessonMedia(r));

  const out = [...allowed];
  if (!out.some(isLessonMedia)) {
    const media = parseLessonMedia(lesson.media);
    if (media) out.push(media);
  }
  if (!out.some((r) => isInteractiveLessonResource(r) && r.experience.id === lesson.experienceId)) {
    const practice = parseInteractiveLessonResource({
      kind: 'interactive',
      label: lesson.practiceLabel,
      experienceId: lesson.experienceId,
    });
    if (practice) out.push(practice);
  }
  return out;
}
