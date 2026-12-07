/**
 * Daily learner lifecycle nudges — not started (48h+), stall (7d idle), course complete.
 * In-app always (idempotent dedupe); branded email when CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true.
 */

import {
  COMPLETED_ENROLLMENT_STATUS_LIST,
  isEnrollmentCompleted,
} from '@/lib/lms/enrollment-completion';
import {
  COMPLETE_LOOKBACK_DAYS,
  MS_PER_DAY,
  allowLifecycleEmail,
  completeDedupeKey,
  completionCertificateApiPath,
  courseIsPublishedForNudge,
  enrollmentHasStarted,
  isNotStartedDue,
  isStalledDue,
  learnCoursePath,
  lifecycleNotificationContent,
  notStartedDedupeKey,
  stalledDedupeKey,
  type LifecycleMilestone,
} from '@/lib/lms/learner-lifecycle';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { isEmailConfigured } from '@/lib/server/email';
import { getFirstLessonLearnPath } from '@/lib/server/first-lesson';
import {
  isLearnerLifecycleEmailsEnabled,
  isLearnerLifecycleNudgesEnabled,
} from '@/lib/server/learner-lifecycle-flag';
import {
  getLearnerLifecycleRunLimits,
  isEnrollmentWithinNudgeMaxAge,
} from '@/lib/server/learner-lifecycle-limits';
import { createNotification } from '@/lib/server/notifications';
import { sendLearnerLifecycleEmail } from '@/lib/server/transactional-email';

export type LearnerLifecycleRunResult = {
  scanned: { notStarted: number; stalled: number; complete: number };
  dispatched: number;
  emailed: number;
  /** Set when `dryRun` — notifications that would have been created. */
  would_dispatch?: number;
  dryRun?: boolean;
  skipped_feature_off: boolean;
  failures: Array<{ enrollmentId: string; reason: string }>;
};

export type LearnerLifecycleRunOptions = {
  dryRun?: boolean;
};

const CREDENTIALS_PATH = '/dashboard/student/credentials';

async function lastActivityAt(
  studentId: string,
  courseId: string,
  enrolledAt: Date
): Promise<Date> {
  const agg = await prisma.lmsLessonProgress.aggregate({
    where: { studentId, lesson: { module: { courseId } } },
    _max: { lastAccessedAt: true },
  });
  return agg._max.lastAccessedAt ?? enrolledAt;
}

async function hasAnyLessonProgress(studentId: string, courseId: string): Promise<boolean> {
  const row = await prisma.lmsLessonProgress.findFirst({
    where: { studentId, lesson: { module: { courseId } } },
    select: { id: true },
  });
  return row !== null;
}

async function dispatchMilestone(params: {
  userId: string;
  enrollmentId: string;
  milestone: LifecycleMilestone;
  dedupeKey: string;
  linkUrl: string;
  /** Full URL for email CTA (defaults to linkUrl on app origin). */
  emailActionPath?: string;
  courseTitle: string;
  emailTo: string | null;
  emailName: string;
  resumeReminderOptIn: string | null;
  emailsSentToday: Set<string>;
  dryRun?: boolean;
}): Promise<{ created: boolean; emailed: boolean }> {
  if (params.dryRun) {
    const existing = await prisma.lmsNotification.findUnique({
      where: { dedupeKey: params.dedupeKey },
      select: { id: true },
    });
    if (existing) return { created: false, emailed: false };
    return { created: true, emailed: false };
  }

  const { title, body } = lifecycleNotificationContent(params.milestone, params.courseTitle);
  const { created } = await createNotification({
    userId: params.userId,
    type: 'learner_lifecycle',
    title,
    body,
    linkUrl: params.linkUrl,
    dedupeKey: params.dedupeKey,
  });
  if (!created) return { created: false, emailed: false };

  let emailed = false;
  const mayEmail =
    isLearnerLifecycleEmailsEnabled() &&
    isEmailConfigured() &&
    params.emailTo &&
    allowLifecycleEmail(params.resumeReminderOptIn) &&
    !params.emailsSentToday.has(params.userId);

  if (mayEmail) {
    const appOrigin = getAppOrigin();
    const credentialsUrl = `${appOrigin.replace(/\/$/, '')}${CREDENTIALS_PATH}`;
    const actionPath = params.emailActionPath ?? params.linkUrl;
    const actionUrl = `${appOrigin.replace(/\/$/, '')}${actionPath}`;
    try {
      await sendLearnerLifecycleEmail({
        to: params.emailTo!,
        name: params.emailName,
        courseTitle: params.courseTitle,
        milestone: params.milestone,
        actionUrl,
        credentialsUrl,
        appOrigin,
      });
      params.emailsSentToday.add(params.userId);
      emailed = true;
    } catch (e) {
      console.error('[learner-lifecycle] email failed', params.enrollmentId, e);
    }
  }
  return { created: true, emailed };
}

/** Fire in-app (+ optional email) when an enrolment newly completes. Idempotent on enrollment id. */
export async function notifyEnrollmentCourseComplete(enrollmentId: string): Promise<boolean> {
  if (!isLearnerLifecycleNudgesEnabled()) return false;

  const enr = await prisma.lmsEnrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      studentId: true,
      status: true,
      student: {
        select: {
          email: true,
          fullName: true,
          resumeReminderOptIn: true,
          isVerified: true,
          isActive: true,
        },
      },
      course: { select: { title: true, status: true } },
    },
  });
  if (!enr || !enr.student.isActive || !enr.student.isVerified) return false;
  if (!courseIsPublishedForNudge(enr.course.status)) return false;
  if (!isEnrollmentCompleted(enr.status)) return false;

  const name = enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
  const { created } = await dispatchMilestone({
    userId: enr.studentId,
    enrollmentId: enr.id,
    milestone: 'course_complete',
    dedupeKey: completeDedupeKey(enr.id),
    linkUrl: CREDENTIALS_PATH,
    emailActionPath: completionCertificateApiPath(enr.id),
    courseTitle: enr.course.title,
    emailTo: enr.student.email,
    emailName: name,
    resumeReminderOptIn: enr.student.resumeReminderOptIn,
    emailsSentToday: new Set<string>(),
  });
  return created;
}

export async function runLearnerLifecycleNudges(
  now: Date = new Date(),
  options: LearnerLifecycleRunOptions = {}
): Promise<LearnerLifecycleRunResult> {
  const dryRun = options.dryRun === true;

  if (!isLearnerLifecycleNudgesEnabled()) {
    return {
      scanned: { notStarted: 0, stalled: 0, complete: 0 },
      dispatched: 0,
      emailed: 0,
      dryRun,
      skipped_feature_off: true,
      failures: [],
    };
  }

  const lookback = new Date(now.getTime() - COMPLETE_LOOKBACK_DAYS * MS_PER_DAY);
  let dispatched = 0;
  let emailed = 0;
  let wouldDispatch = 0;
  const failures: Array<{ enrollmentId: string; reason: string }> = [];
  const emailsSentToday = new Set<string>();

  const activeEnrollments = await prisma.lmsEnrollment.findMany({
    where: {
      status: 'active',
      prerequisiteGated: false,
      student: { isActive: true },
    },
    select: {
      id: true,
      studentId: true,
      courseId: true,
      enrolledAt: true,
      lastAccessedLessonId: true,
      student: {
        select: { email: true, fullName: true, resumeReminderOptIn: true, isVerified: true },
      },
      course: { select: { slug: true, title: true, status: true } },
    },
  });

  const { maxEnrollmentDays, perRunCap } = getLearnerLifecycleRunLimits();
  let notStartedCandidates = 0;
  let stalledCandidates = 0;
  let notStartedDispatchedThisRun = 0;
  let stalledDispatchedThisRun = 0;

  for (const enr of activeEnrollments) {
    if (!courseIsPublishedForNudge(enr.course.status)) continue;
    if (!enr.student.isVerified) continue;

    try {
      const hasProgress =
        enr.lastAccessedLessonId === null
          ? await hasAnyLessonProgress(enr.studentId, enr.courseId)
          : false;
      const started = enrollmentHasStarted(enr.lastAccessedLessonId, hasProgress);

      if (!started && isNotStartedDue(enr.enrolledAt, now)) {
        notStartedCandidates += 1;
        if (!isEnrollmentWithinNudgeMaxAge(enr.enrolledAt, now, maxEnrollmentDays)) {
          continue;
        }
        if (notStartedDispatchedThisRun >= perRunCap) {
          continue;
        }
        const learnPath =
          (await getFirstLessonLearnPath(enr.course.slug)) ??
          learnCoursePath(enr.course.slug, null);
        const name = enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
        const { created, emailed: sent } = await dispatchMilestone({
          userId: enr.studentId,
          enrollmentId: enr.id,
          milestone: 'not_started_d2',
          dedupeKey: notStartedDedupeKey(enr.id),
          linkUrl: learnPath,
          courseTitle: enr.course.title,
          emailTo: enr.student.email,
          emailName: name,
          resumeReminderOptIn: enr.student.resumeReminderOptIn,
          emailsSentToday,
          dryRun,
        });
        if (created) {
          notStartedDispatchedThisRun += 1;
          if (dryRun) wouldDispatch += 1;
          else dispatched += 1;
        }
        if (sent) emailed += 1;
        continue;
      }

      if (started) {
        const lastAt = await lastActivityAt(enr.studentId, enr.courseId, enr.enrolledAt);
        if (isStalledDue(lastAt, now)) {
          stalledCandidates += 1;
          if (!isEnrollmentWithinNudgeMaxAge(enr.enrolledAt, now, maxEnrollmentDays)) {
            continue;
          }
          if (stalledDispatchedThisRun >= perRunCap) {
            continue;
          }
          const learnPath = learnCoursePath(enr.course.slug, enr.lastAccessedLessonId);
          const name =
            enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
          const { created, emailed: sent } = await dispatchMilestone({
            userId: enr.studentId,
            enrollmentId: enr.id,
            milestone: 'stalled_d7',
            dedupeKey: stalledDedupeKey(enr.id, lastAt),
            linkUrl: learnPath,
            courseTitle: enr.course.title,
            emailTo: enr.student.email,
            emailName: name,
            resumeReminderOptIn: enr.student.resumeReminderOptIn,
            emailsSentToday,
            dryRun,
          });
          if (created) {
            stalledDispatchedThisRun += 1;
            if (dryRun) wouldDispatch += 1;
            else dispatched += 1;
          }
          if (sent) emailed += 1;
        }
      }
    } catch (e) {
      failures.push({
        enrollmentId: enr.id,
        reason: e instanceof Error ? e.message : 'unknown',
      });
    }
  }

  const completions = await prisma.lmsEnrollment.findMany({
    where: {
      status: { in: [...COMPLETED_ENROLLMENT_STATUS_LIST] },
      OR: [
        { firstCompletedAt: { gte: lookback } },
        { firstCompletedAt: null, completedAt: { gte: lookback } },
      ],
      student: { isActive: true },
    },
    select: {
      id: true,
      studentId: true,
      student: {
        select: { email: true, fullName: true, resumeReminderOptIn: true, isVerified: true },
      },
      course: { select: { title: true, slug: true, status: true } },
    },
  });

  for (const enr of completions) {
    if (!courseIsPublishedForNudge(enr.course.status)) continue;
    if (!enr.student.isVerified) continue;
    try {
      const name = enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
      const { created, emailed: sent } = await dispatchMilestone({
        userId: enr.studentId,
        enrollmentId: enr.id,
        milestone: 'course_complete',
        dedupeKey: completeDedupeKey(enr.id),
        linkUrl: CREDENTIALS_PATH,
        emailActionPath: completionCertificateApiPath(enr.id),
        courseTitle: enr.course.title,
        emailTo: enr.student.email,
        emailName: name,
        resumeReminderOptIn: enr.student.resumeReminderOptIn,
        emailsSentToday,
        dryRun,
      });
      if (created) {
        if (dryRun) wouldDispatch += 1;
        else dispatched += 1;
      }
      if (sent) emailed += 1;
    } catch (e) {
      failures.push({
        enrollmentId: enr.id,
        reason: e instanceof Error ? e.message : 'unknown',
      });
    }
  }

  return {
    scanned: {
      notStarted: notStartedCandidates,
      stalled: stalledCandidates,
      complete: completions.length,
    },
    dispatched,
    emailed,
    would_dispatch: dryRun ? wouldDispatch : undefined,
    dryRun: dryRun || undefined,
    skipped_feature_off: false,
    failures,
  };
}
