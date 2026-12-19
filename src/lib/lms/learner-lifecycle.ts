/**
 * Learner lifecycle nudges — pure eligibility, copy, and idempotency keys.
 * Cron in `learner-lifecycle-nudges.ts` uses these; unit-tested without a database.
 */

import { isPublishedCourseStatus } from '@/lib/courses/course-status';

export const MS_PER_DAY = 86_400_000;
/** Minimum hours after enroll before "not started" (avoid clashing with welcome email). */
export const NOT_STARTED_MIN_HOURS = 48;
export const STALL_IDLE_DAYS = 7;
/** Cron scans completions with firstCompletedAt within this window (dedupe still one-shot). */
export const COMPLETE_LOOKBACK_DAYS = 4;

export type LifecycleMilestone = 'not_started_d2' | 'stalled_d7' | 'course_complete';

export function hoursSince(start: Date, now: Date): number {
  return (now.getTime() - start.getTime()) / (60 * 60 * 1000);
}

export function daysSince(start: Date, now: Date): number {
  return Math.floor((now.getTime() - start.getTime()) / MS_PER_DAY);
}

/** True when enroll is old enough for the day-2 not-started nudge. */
export function isNotStartedDue(enrolledAt: Date, now: Date): boolean {
  return hoursSince(enrolledAt, now) >= NOT_STARTED_MIN_HOURS;
}

/** True when last learning activity is at least STALL_IDLE_DAYS ago. */
export function isStalledDue(lastActivityAt: Date, now: Date): boolean {
  return daysSince(lastActivityAt, now) >= STALL_IDLE_DAYS;
}

export function notStartedDedupeKey(enrollmentId: string): string {
  return `learner:not_started:${enrollmentId}`;
}

/** One stall nudge per idle episode — keyed on the last-activity calendar day (UTC). */
export function stalledDedupeKey(enrollmentId: string, lastActivityAt: Date): string {
  return `learner:stalled:${enrollmentId}:${lastActivityAt.toISOString().slice(0, 10)}`;
}

export function completeDedupeKey(enrollmentId: string): string {
  return `learner:complete:${enrollmentId}`;
}

export function learnCoursePath(courseSlug: string, lessonId?: string | null): string {
  const base = `/dashboard/learn/${encodeURIComponent(courseSlug)}`;
  if (!lessonId) return base;
  return `${base}?lesson=${encodeURIComponent(lessonId)}`;
}

export function completionCertificateApiPath(enrollmentId: string): string {
  return `/api/lms/enrollments/${encodeURIComponent(enrollmentId)}/certificate`;
}

/** Learner has opened the course (lesson pointer or any progress row). */
export function enrollmentHasStarted(
  lastAccessedLessonId: string | null,
  hasLessonProgress: boolean,
): boolean {
  return lastAccessedLessonId !== null || hasLessonProgress;
}

/**
 * Nudge only about a published course. `status` decides (#137); the legacy `isPublished` column
 * is not read, so a course published by status is never skipped and a draft is never nudged.
 */
export function courseIsPublishedForNudge(status: string | null | undefined): boolean {
  return isPublishedCourseStatus(status);
}

export function lifecycleNotificationContent(
  milestone: LifecycleMilestone,
  courseTitle: string,
): { title: string; body: string } {
  switch (milestone) {
    case 'not_started_d2':
      return {
        title: `Ready when you are — ${courseTitle}`,
        body: `You are enrolled in ${courseTitle}. When you have a quiet moment, open lesson 1 and work through it at your own pace.`,
      };
    case 'stalled_d7':
      return {
        title: `Continue ${courseTitle}`,
        body: `It has been a little while since you opened ${courseTitle}. Pick up from your last lesson — even one short session keeps the momentum going.`,
      };
    case 'course_complete':
      return {
        title: `Course complete — ${courseTitle}`,
        body: `Well done finishing ${courseTitle}. Download your certificate and check your CEC progress when you are ready for the next step.`,
      };
  }
}

/** Whether lifecycle email may send (service email; honour explicit none on resume opt-in). */
export function allowLifecycleEmail(resumeReminderOptIn: string | null | undefined): boolean {
  const v = (resumeReminderOptIn ?? 'email').toLowerCase().trim();
  return v !== 'none';
}