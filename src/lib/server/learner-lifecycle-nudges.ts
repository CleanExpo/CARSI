/**
 * Daily learner lifecycle nudges — not started (48h+), stall (7d idle), course complete.
 * In-app always (idempotent dedupe); branded email when CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true.
 */

import {
  COMPLETE_LOOKBACK_DAYS,
  allowLifecycleEmail,
  completeDedupeKey,
  isNotStartedDue,
  isStalledDue,
  learnCoursePath,
  lifecycleNotificationContent,
  notStartedDedupeKey,
  stalledDedupeKey,
  type LifecycleMilestone,
  MS_PER_DAY,
} from '@/lib/lms/learner-lifecycle';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';
import { getAppOrigin } from '@/lib/server/app-url';
import { getFirstLessonLearnPath } from '@/lib/server/first-lesson';
import { isEmailConfigured } from '@/lib/server/email';
import {
  isLearnerLifecycleEmailsEnabled,
  isLearnerLifecycleNudgesEnabled,
} from '@/lib/server/learner-lifecycle-flag';
import { createNotification } from '@/lib/server/notifications';
import { prisma } from '@/lib/prisma';
import { sendLearnerLifecycleEmail } from '@/lib/server/transactional-email';

export type LearnerLifecycleRunResult = {
  scanned: { notStarted: number; stalled: number; complete: number };
  dispatched: number;
  emailed: number;
  skipped_feature_off: boolean;
  failures: Array<{ enrollmentId: string; reason: string }>;
};

const CREDENTIALS_PATH = '/dashboard/student/credentials';

async function lastActivityAt(
  studentId: string,
  courseId: string,
  enrolledAt: Date,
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
  courseTitle: string;
  emailTo: string | null;
  emailName: string;
  resumeReminderOptIn: string | null;
  emailsSentToday: Set<string>;
}): Promise<{ created: boolean; emailed: boolean }> {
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
    const actionUrl = `${appOrigin.replace(/\/$/, '')}${params.linkUrl}`;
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

export async function runLearnerLifecycleNudges(
  now: Date = new Date(),
): Promise<LearnerLifecycleRunResult> {
  if (!isLearnerLifecycleNudgesEnabled()) {
    return {
      scanned: { notStarted: 0, stalled: 0, complete: 0 },
      dispatched: 0,
      emailed: 0,
      skipped_feature_off: true,
      failures: [],
    };
  }

  const lookback = new Date(now.getTime() - COMPLETE_LOOKBACK_DAYS * MS_PER_DAY);
  let dispatched = 0;
  let emailed = 0;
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
      course: { select: { slug: true, title: true, isPublished: true } },
    },
  });

  let notStartedCandidates = 0;
  let stalledCandidates = 0;

  for (const enr of activeEnrollments) {
    if (enr.course.isPublished === false) continue;
    if (!enr.student.isVerified) continue;

    try {
      const started =
        enr.lastAccessedLessonId !== null || (await hasAnyLessonProgress(enr.studentId, enr.courseId));

      if (!started && isNotStartedDue(enr.enrolledAt, now)) {
        notStartedCandidates += 1;
        const learnPath =
          (await getFirstLessonLearnPath(enr.course.slug)) ??
          learnCoursePath(enr.course.slug, null);
        const name =
          enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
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
        });
        if (created) dispatched += 1;
        if (sent) emailed += 1;
        continue;
      }

      if (started && !isEnrollmentCompleted('active')) {
        const lastAt = await lastActivityAt(enr.studentId, enr.courseId, enr.enrolledAt);
        if (isStalledDue(lastAt, now)) {
          stalledCandidates += 1;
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
          });
          if (created) dispatched += 1;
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
      status: { in: ['completed', 'complete'] },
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
      course: { select: { title: true, slug: true, isPublished: true } },
    },
  });

  for (const enr of completions) {
    if (enr.course.isPublished === false) continue;
    if (!enr.student.isVerified) continue;
    try {
      const name = enr.student.fullName?.trim() || enr.student.email?.split('@')[0] || 'Learner';
      const { created, emailed: sent } = await dispatchMilestone({
        userId: enr.studentId,
        enrollmentId: enr.id,
        milestone: 'course_complete',
        dedupeKey: completeDedupeKey(enr.id),
        linkUrl: CREDENTIALS_PATH,
        courseTitle: enr.course.title,
        emailTo: enr.student.email,
        emailName: name,
        resumeReminderOptIn: enr.student.resumeReminderOptIn,
        emailsSentToday,
      });
      if (created) dispatched += 1;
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
    skipped_feature_off: false,
    failures,
  };
}