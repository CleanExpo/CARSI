import type { ResumeSnapshot } from '@/lib/server/learner-dashboard-data';
import type { EnrollmentDto } from '@/lib/server/learner-dashboard-data';
import type { RenewalCourseSuggestion } from '@/types/renewal';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';

export type AnnualMemberNextAction =
  | {
      kind: 'continue';
      href: string;
      title: string;
      subtitle: string;
      courseTitle: string;
    }
  | {
      kind: 'enrol';
      href: string;
      title: string;
      subtitle: string;
      courseTitle: string;
    }
  | {
      kind: 'browse';
      href: string;
      title: string;
      subtitle: string;
    }
  | {
      kind: 'credentials';
      href: string;
      title: string;
      subtitle: string;
    };

function learnHref(enr: EnrollmentDto): string {
  if (enr.last_lesson_id) {
    return `/dashboard/learn/${encodeURIComponent(enr.course_slug)}?lesson=${encodeURIComponent(enr.last_lesson_id)}`;
  }
  return `/dashboard/learn/${encodeURIComponent(enr.course_slug)}`;
}

/** Highest-priority honest CTA for an entitled annual member. Pure — no I/O. */
export function resolveAnnualMemberNextAction(input: {
  resume: ResumeSnapshot | null;
  enrollments: EnrollmentDto[];
  recommendations: RenewalCourseSuggestion[];
  enrolledSlugs: Set<string>;
}): AnnualMemberNextAction {
  if (input.resume) {
    return {
      kind: 'continue',
      href: input.resume.resume_href,
      title: 'Continue your lesson',
      subtitle: input.resume.lesson_title,
      courseTitle: input.resume.course_title,
    };
  }

  const inProgress = input.enrollments.find(
    (e) => !isEnrollmentCompleted(e.status) && (e.completion_percentage ?? 0) > 0
  );
  if (inProgress) {
    return {
      kind: 'continue',
      href: learnHref(inProgress),
      title: 'Pick up your course',
      subtitle: inProgress.last_lesson_title
        ? `Last: ${inProgress.last_lesson_title}`
        : `${Math.round(inProgress.completion_percentage)}% complete`,
      courseTitle: inProgress.course_title,
    };
  }

  const startedNotProgressed = input.enrollments.find(
    (e) => !isEnrollmentCompleted(e.status) && (e.completion_percentage ?? 0) <= 0
  );
  if (startedNotProgressed) {
    return {
      kind: 'continue',
      href: learnHref(startedNotProgressed),
      title: 'Start where you enrolled',
      subtitle: 'Your course is ready — open the first lesson when you are.',
      courseTitle: startedNotProgressed.course_title,
    };
  }

  const suggestion = input.recommendations.find((c) => !input.enrolledSlugs.has(c.slug));
  if (suggestion) {
    return {
      kind: 'enrol',
      href: `/dashboard/courses/${encodeURIComponent(suggestion.slug)}`,
      title: 'Enrol in your next course',
      subtitle: suggestion.reason,
      courseTitle: suggestion.title,
    };
  }

  const completedWithCert = input.enrollments.find(
    (e) => isEnrollmentCompleted(e.status) && e.certificate_issued_at
  );
  if (completedWithCert) {
    return {
      kind: 'credentials',
      href: '/dashboard/student/credentials',
      title: 'View your credentials',
      subtitle: 'Download certificates and check verified IICRC CEC where a course is approved.',
    };
  }

  return {
    kind: 'browse',
    href: '/dashboard/courses',
    title: 'Explore the catalogue',
    subtitle:
      'Every published course is included in your membership. Enrol in each one you want to take.',
  };
}

export function membershipYearProgressPercent(input: {
  memberSince: Date;
  currentPeriodEnd: Date | null;
  now?: Date;
}): number {
  const now = input.now ?? new Date();
  // A renewed member joined years ago, but the bar is about the CURRENT year, so the start is never
  // earlier than one year before the period ends.
  const yearBeforeEnd = input.currentPeriodEnd ? new Date(input.currentPeriodEnd) : null;
  yearBeforeEnd?.setUTCFullYear(yearBeforeEnd.getUTCFullYear() - 1);
  const start = Math.max(input.memberSince.getTime(), yearBeforeEnd?.getTime() ?? 0);
  const end = input.currentPeriodEnd?.getTime() ?? start + 365 * 24 * 60 * 60 * 1000;
  const total = end - start;
  if (total <= 0) return 0;
  const elapsed = now.getTime() - start;
  return Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
}
