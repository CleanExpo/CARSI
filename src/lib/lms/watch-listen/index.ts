import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import { WATCH_LISTEN_ON_HOLD } from '@/lib/lms/interactive-lesson-ids';
import { parseLessonMedia } from '@/lib/lms/lesson-media';
import {
  isInteractiveLessonResource,
  isLessonMedia,
  type LessonResource,
} from '@/lib/lms/lesson-resources';

import ppeLessons from './ppe-lessons.json';
import waterLessons from './water-lessons.json';

interface WatchListenLesson {
  lessonId: string;
  experienceId: string;
  practiceLabel: string;
  media: unknown;
}

/** Courses whose lessons carry a short video, a spoken version and a job scenario. */
const WATCH_LISTEN_COURSES: Record<string, readonly WatchListenLesson[]> = {
  'introduction-to-using-personal-protective-equipment': ppeLessons,
  'introduction-to-water-damage-restoration': waterLessons,
};

/** Where a course keeps its watch-and-listen files. Nothing else is stored there. */
const mediaFolder = (courseSlug: string) => `/courses/${courseSlug}/media/`;

/**
 * Every address a stored value could open on this site, in one plain form: decoded, lower case,
 * with single slashes and no `.` or `..` steps. A host name is kept as an ordinary first step, so
 * full, protocol-relative and wrapped addresses all still contain the folder they point into.
 */
function plainPaths(value: string): string[] {
  const decode = (part: string) => {
    let text = part;
    for (let previous = ''; previous !== text;) {
      previous = text;
      text = text.replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
        String.fromCharCode(parseInt(hex, 16))
      );
    }
    return text;
  };
  // An encoded `?` or `#` is part of a folder name, but inside a wrapped address it can end the
  // path. Both readings are checked.
  return value
    .split(/[?#]/)
    .map(decode)
    .flatMap((part) => [part, ...part.split(/[?#]/)])
    .map((part) =>
      part
        .replace(/[\t\n\r]/g, '')
        .replace(/\\/g, '/')
        .toLowerCase()
    )
    .map((part) => {
      const steps: string[] = [];
      for (const step of part.split('/')) {
        if (step === '..') steps.pop();
        else if (step !== '' && step !== '.') steps.push(step);
      }
      return `/${steps.join('/')}/`;
    });
}

/** Looks at every piece of text in a resource, so no kind of resource can carry a held file. */
function pointsInto(value: unknown, folders: readonly string[]): boolean {
  if (typeof value === 'string') {
    return plainPaths(value).some((path) => folders.some((folder) => path.includes(folder)));
  }
  if (!value || typeof value !== 'object') return false;
  return Object.values(value).some((inner) => pointsInto(inner, folders));
}

/**
 * Removes everything on hold, wherever a copy has been stored: held scenarios by id, and the
 * whole media folder of any course that has a lesson on hold.
 */
function removeHeld(resources: LessonResource[], onHold: ReadonlySet<string>): LessonResource[] {
  const scenarios = new Set<string>();
  const folders: string[] = [];
  for (const [courseSlug, lessons] of Object.entries(WATCH_LISTEN_COURSES)) {
    const held = lessons.filter((l) => onHold.has(l.lessonId));
    if (held.length > 0) folders.push(mediaFolder(courseSlug));
    for (const lesson of held) scenarios.add(lesson.experienceId);
  }
  if (folders.length === 0) return resources;
  return resources.filter(
    (r) =>
      !(isInteractiveLessonResource(r) && scenarios.has(r.experience.id)) && !pointsInto(r, folders)
  );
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
