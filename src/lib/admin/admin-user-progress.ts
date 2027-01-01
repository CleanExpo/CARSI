import {
  loadAdminCatalogSource,
  type AdminCatalogCourseOption,
} from '@/lib/admin/admin-catalog-source';
import { enrollmentIsStripePaid, revenueAudForPaidCount } from '@/lib/admin/admin-ops-metrics';
import type { AdminCatalogCourse } from '@/lib/admin/load-admin-catalog';
import { buildAdminCatalogFromSeed } from '@/lib/lms-seed-catalog';
import { prisma } from '@/lib/prisma';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';
import type { CertificateDay } from '@/lib/certificate/certificate-day';
import { resolveCourseCredit } from '@/lib/server/course-cec-hours';
import { getRenewalSummaryByEnrollmentIds } from '@/lib/server/iicrc-renewal-communication';

export type { AdminCatalogCourseOption };

export type AdminCourseModuleProgress = {
  moduleNo: number;
  title: string;
  lessonTitle: string;
  completed: boolean;
};

export type AdminCourseProgressForUser = {
  enrollmentId: string;
  courseSlug: string;
  courseTitle: string;
  status: string;
  enrolledAt: string;
  /** The day of the completion `resolvedCecHours` was earned by. */
  completedDay: CertificateDay | null;
  paymentReference: string | null;
  certificateIssuedAt: string | null;
  /** Paid through Stripe Checkout and not refunded or revoked (GP-763). */
  paidViaStripe: boolean;
  /** Registry-resolved CEC hours (GP-498) — null when the course has no IICRC approval.
   *  Named distinctly from the raw `cecHours` column so no surface can render the stale value. */
  resolvedCecHours: number | null;
  discipline: string | null;
  totalLessons: number;
  completedLessons: number;
  completionPct: number;
  completedModules: number;
  remainingLessons: number;
  modules: AdminCourseModuleProgress[];
  renewalSubmissionId: string | null;
  renewalStatus: string | null;
  /** Where the email itself stands. `unconfirmed` means it may have gone and must be checked. */
  renewalDeliveryStatus: string | null;
  renewalCommunicationCount: number;
  renewalSentAt: string | null;
};

export type AdminUserProgress = {
  userId: string;
  email: string;
  fullName: string | null;
  role: string | null;
  isActive: boolean;
  isVerified: boolean;
  iicrcMemberNumber: string | null;
  iicrcExpiryDate: string | null;
  createdAt: string;
  updatedAt: string;
  lastActiveAt: string | null;
  overallCompletionPct: number;
  enrollmentCount: number;
  completedCourseCount: number;
  activeCourseCount: number;
  neverStartedCount: number;
  /** Stripe-bought seat, still active, zero lessons — the “Bought, not started” filter. */
  boughtNotStartedCount: number;
  paidEnrollmentCount: number;
  certificatesCount: number;
  /** 0 with no Stripe-paid enrolments; null when there are some (price at purchase unknown). */
  spentAud: number | null;
  enrollments: AdminCourseProgressForUser[];
};

export type AdminCatalogContext = {
  catalogBySlug: Map<string, AdminCatalogCourse>;
  catalogSlugs: string[];
  catalogCourses: AdminCatalogCourseOption[];
  catalogMeta: { totalCoursesInCatalog: number; excelPath: string };
};

export function normalizeEnrollmentStatus(status: string): 'completed' | 'active' | 'other' {
  const s = (status ?? '').toLowerCase().trim();
  if (s === 'completed' || s === 'complete') return 'completed';
  if (['active', 'enrolled', 'in_progress', 'in progress', 'started'].includes(s)) return 'active';
  return 'other';
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function completionPct(completed: number, total: number) {
  if (total <= 0) return completed > 0 ? 100 : 0;
  return Math.round((clamp(completed, 0, total) / total) * 100);
}

function buildModuleProgress(course: AdminCatalogCourse, completedModulesCount: number) {
  const totalModules = course.modules.length;
  const completed = clamp(completedModulesCount, 0, totalModules);
  return course.modules
    .slice()
    .sort((a, b) => a.moduleNo - b.moduleNo)
    .map((m, idx) => ({
      moduleNo: m.moduleNo,
      title: m.title,
      lessonTitle: m.lessons[0]?.title ?? m.title,
      completed: idx < completed,
    }));
}

export function getAdminCatalogContext(): AdminCatalogContext {
  const catalog = buildAdminCatalogFromSeed();
  const catalogCourses = catalog.courses;
  const catalogBySlug = new Map(catalogCourses.map((c) => [c.slug, c]));
  return {
    catalogBySlug,
    catalogSlugs: Array.from(catalogBySlug.keys()),
    catalogCourses: catalogCourses
      .map((c) => ({ slug: c.slug, title: c.title, moduleCount: c.moduleCount }))
      .sort((a, b) => a.title.localeCompare(b.title)),
    catalogMeta: {
      totalCoursesInCatalog: catalogCourses.length,
      excelPath: catalog.excelPath,
    },
  };
}

type EnrollmentRow = {
  id: string;
  studentId: string;
  courseId: string;
  status: string;
  paymentReference: string | null;
  enrolledAt: Date;
  completedAt: Date | null;
  firstCompletedAt: Date | null;
  certificateIssuedAt: Date | null;
  course: {
    id: string;
    slug: string;
    title: string;
    iicrcDiscipline: string | null;
    modules: { lessons: { id: string }[] }[];
  };
};

type UserRow = {
  id: string;
  email: string;
  fullName: string | null;
  role: string | null;
  isActive: boolean;
  isVerified: boolean;
  iicrcMemberNumber: string | null;
  iicrcExpiryDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function lessonCountForEnrollment(
  e: EnrollmentRow,
  catalogBySlug: Map<string, AdminCatalogCourse>
): number {
  const fromCatalog = catalogBySlug.get(e.course.slug.trim().toLowerCase())?.moduleCount;
  if (fromCatalog != null && fromCatalog > 0) return fromCatalog;

  const fromDbLessons = e.course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  if (fromDbLessons > 0) return fromDbLessons;

  const moduleCount = e.course.modules.length;
  return moduleCount > 0 ? moduleCount : 0;
}

function completedLessonsForEnrollment(
  userId: string,
  e: EnrollmentRow,
  totalLessons: number,
  completedLessonCounts: Map<string, number>
): number {
  if (normalizeEnrollmentStatus(e.status) === 'completed') {
    return totalLessons;
  }
  const key = `${userId}-${e.courseId}`;
  return clamp(completedLessonCounts.get(key) ?? 0, 0, totalLessons);
}

export function mapUserToAdminProgress(
  user: UserRow,
  userEnrollments: EnrollmentRow[],
  catalogBySlug: Map<string, AdminCatalogCourse>,
  completedLessonCounts: Map<string, number>,
  lastActiveAt: Date | null,
  renewalByEnrollment?: Map<
    string,
    {
      submission_id: string;
      status: string;
      renewal_status: string;
      sent_at: string | null;
      communication_count: number;
    }
  >
): AdminUserProgress {
  const totalLessonsSum = userEnrollments.reduce(
    (acc, e) => acc + lessonCountForEnrollment(e, catalogBySlug),
    0
  );

  const completedLessonsSum = userEnrollments.reduce((acc, e) => {
    const totalLessons = lessonCountForEnrollment(e, catalogBySlug);
    return acc + completedLessonsForEnrollment(user.id, e, totalLessons, completedLessonCounts);
  }, 0);

  const overallCompletionPct = completionPct(completedLessonsSum, totalLessonsSum);

  const enrollmentsProgress: AdminCourseProgressForUser[] = userEnrollments.map((e) => {
    const courseSlug = e.course.slug;
    const course = catalogBySlug.get(courseSlug.trim().toLowerCase());
    const totalLessons = lessonCountForEnrollment(e, catalogBySlug);
    const completedLessons = completedLessonsForEnrollment(
      user.id,
      e,
      totalLessons,
      completedLessonCounts
    );
    const completedModules = completedLessons;
    const remainingLessons = Math.max(0, totalLessons - completedModules);
    const pctFromLessons =
      totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
    const pct = normalizeEnrollmentStatus(e.status) === 'completed' ? 100 : pctFromLessons;

    const renewal = renewalByEnrollment?.get(e.id);
    // 'claim': the page offers the IICRC send from this figure, and the send uses the same rule.
    const credit = resolveCourseCredit({ slug: e.course.slug, enrollment: e, use: 'claim' });

    return {
      enrollmentId: e.id,
      courseSlug,
      courseTitle: e.course.title,
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
      completedDay: e.completedAt ? credit.completedDay : null,
      paymentReference: e.paymentReference,
      certificateIssuedAt: e.certificateIssuedAt?.toISOString() ?? null,
      paidViaStripe: enrollmentIsStripePaid(e),
      // REGISTRY-ONLY, FAIL-CLOSED (GP-498). The admin user-detail view derives IICRC-submission
      // eligibility and the "N CEC" badge from this value — so it must be the gated registry
      // figure, never the stale WP-import `cecHours`. No approval → null (ineligible, no badge).
      resolvedCecHours: credit.earnedHours ?? credit.offeredHours,
      discipline: e.course.iicrcDiscipline,
      totalLessons,
      completedLessons,
      completionPct: pct,
      completedModules,
      remainingLessons,
      modules: course ? buildModuleProgress(course, completedModules) : [],
      renewalSubmissionId: renewal?.submission_id ?? null,
      renewalStatus: renewal?.renewal_status ?? null,
      renewalDeliveryStatus: renewal?.status ?? null,
      renewalCommunicationCount: renewal?.communication_count ?? 0,
      renewalSentAt: renewal?.sent_at ?? null,
    };
  });

  // Completed means the server marked the enrolment completed (GP-432 / GP-769), not 100% lessons.
  const completedCourseCount = enrollmentsProgress.filter((e) =>
    isEnrollmentCompleted(e.status)
  ).length;
  const activeCourseCount = enrollmentsProgress.filter(
    (e) => e.completionPct > 0 && !isEnrollmentCompleted(e.status)
  ).length;
  const neverStartedCount = enrollmentsProgress.filter((e) => {
    const status = normalizeEnrollmentStatus(e.status);
    return status === 'active' && e.completedLessons === 0;
  }).length;
  const boughtNotStartedCount = userEnrollments.filter((e) => {
    const status = normalizeEnrollmentStatus(e.status);
    const done = completedLessonsForEnrollment(
      user.id,
      e,
      lessonCountForEnrollment(e, catalogBySlug),
      completedLessonCounts
    );
    return enrollmentIsStripePaid(e) && status === 'active' && done === 0;
  }).length;
  const paidEnrollmentCount = userEnrollments.filter(enrollmentIsStripePaid).length;
  const certificatesCount = userEnrollments.filter((e) => e.certificateIssuedAt).length;
  const spentAud = revenueAudForPaidCount(paidEnrollmentCount);

  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName ?? null,
    role: user.role ?? null,
    isActive: user.isActive,
    isVerified: user.isVerified,
    iicrcMemberNumber: user.iicrcMemberNumber,
    iicrcExpiryDate: user.iicrcExpiryDate?.toISOString().slice(0, 10) ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    lastActiveAt: lastActiveAt?.toISOString() ?? null,
    overallCompletionPct,
    enrollmentCount: enrollmentsProgress.length,
    completedCourseCount,
    activeCourseCount,
    neverStartedCount,
    boughtNotStartedCount,
    paidEnrollmentCount,
    certificatesCount,
    spentAud,
    enrollments: enrollmentsProgress.sort((a, b) => b.completionPct - a.completionPct),
  };
}

const enrollmentSelect = {
  id: true,
  studentId: true,
  courseId: true,
  status: true,
  paymentReference: true,
  enrolledAt: true,
  completedAt: true,
  firstCompletedAt: true,
  certificateIssuedAt: true,
  course: {
    select: {
      id: true,
      slug: true,
      title: true,
      iicrcDiscipline: true,
      modules: {
        orderBy: { orderIndex: 'asc' },
        select: {
          lessons: { select: { id: true } },
        },
      },
    },
  },
} as const;

const userSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  isVerified: true,
  iicrcMemberNumber: true,
  iicrcExpiryDate: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function fetchCompletedLessonCounts(
  userIds: string[],
  courseIds: string[]
): Promise<Map<string, number>> {
  const completedLessonCounts = new Map<string, number>();
  if (userIds.length === 0 || courseIds.length === 0) return completedLessonCounts;

  const completedRows = await prisma.lmsLessonProgress.findMany({
    where: {
      studentId: { in: userIds },
      completed: true,
      lesson: { module: { courseId: { in: courseIds } } },
    },
    select: {
      studentId: true,
      lesson: { select: { module: { select: { courseId: true } } } },
    },
  });

  for (const row of completedRows) {
    const courseId = row.lesson?.module?.courseId;
    if (!courseId) continue;
    const key = `${row.studentId}-${courseId}`;
    completedLessonCounts.set(key, (completedLessonCounts.get(key) ?? 0) + 1);
  }
  return completedLessonCounts;
}

export async function fetchLastActiveByUserId(
  userIds: string[]
): Promise<Map<string, Date | null>> {
  const lastActiveByUserId = new Map<string, Date | null>();
  if (userIds.length === 0) return lastActiveByUserId;

  const lastActiveRows = await prisma.lmsLessonProgress.groupBy({
    by: ['studentId'],
    where: { studentId: { in: userIds } },
    _max: { lastAccessedAt: true },
  });

  for (const r of lastActiveRows) {
    lastActiveByUserId.set(r.studentId, r._max.lastAccessedAt ?? null);
  }
  return lastActiveByUserId;
}

export async function fetchEnrollmentsForUsers(userIds: string[]): Promise<EnrollmentRow[]> {
  if (userIds.length === 0) return [];
  return prisma.lmsEnrollment.findMany({
    where: { studentId: { in: userIds } },
    select: enrollmentSelect,
    orderBy: { enrolledAt: 'desc' },
  }) as Promise<EnrollmentRow[]>;
}

/** @deprecated Prefer fetchEnrollmentsForUsers — kept for slug-scoped catalog queries. */
export async function fetchCatalogEnrollmentsForUsers(
  userIds: string[],
  catalogSlugs: string[]
): Promise<EnrollmentRow[]> {
  if (userIds.length === 0) return [];
  return prisma.lmsEnrollment.findMany({
    where: {
      studentId: { in: userIds },
      course: { slug: { in: catalogSlugs } },
    },
    select: enrollmentSelect,
    orderBy: { enrolledAt: 'desc' },
  }) as Promise<EnrollmentRow[]>;
}

export async function getAdminUserDetail(userId: string): Promise<{
  user: AdminUserProgress;
  roleNames: string[];
  catalogCourses: AdminCatalogCourseOption[];
} | null> {
  const catalog = await loadAdminCatalogSource();
  const catalogBySlug = catalog.catalogBySlug;
  const catalogCourses = catalog.catalogCourses;

  const user = await prisma.lmsUser.findUnique({
    where: { id: userId },
    select: {
      ...userSelect,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
  if (!user) return null;

  const enrollments = await fetchEnrollmentsForUsers([userId]);
  const courseIds = Array.from(new Set(enrollments.map((e) => e.courseId)));
  const enrollmentIds = enrollments.map((e) => e.id);
  const completedLessonCounts = await fetchCompletedLessonCounts([userId], courseIds);
  const lastActiveMap = await fetchLastActiveByUserId([userId]);
  const renewalByEnrollment = await getRenewalSummaryByEnrollmentIds(enrollmentIds);
  const roleNames = user.userRoles.map((ur) => ur.role.name);

  const progress = mapUserToAdminProgress(
    user,
    enrollments,
    catalogBySlug,
    completedLessonCounts,
    lastActiveMap.get(userId) ?? null,
    renewalByEnrollment
  );

  return {
    user: progress,
    roleNames,
    catalogCourses,
  };
}
