import { prisma } from '@/lib/prisma';
import { normalizePublicAssetUrl } from '@/lib/remote-image';
import type { CertificateDay } from '@/lib/certificate/certificate-day';
import { resolveCourseCredit } from '@/lib/server/course-cec-hours';
import { getCecSubmissionsByEnrollmentIds } from '@/lib/server/iicrc-cec-submission';
import { ACCESS_GRANTING_STATUS_LIST, isEnrolmentAccessAllowed } from '@/lib/server/enrollment-access';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';

/** Client / API shape for `EnrolledCourseList` and enrollments/me. */
export interface EnrollmentDto {
  id: string;
  course_id: string;
  course_title: string;
  course_slug: string;
  status: string;
  enrolled_at: string;
  completion_percentage: number;
  thumbnail_url?: string | null;
  last_lesson_id?: string | null;
  last_lesson_title?: string | null;
  last_activity_at?: string | null;
  /** The day of the completion `cec_hours` was earned by. */
  completed_at?: CertificateDay | null;
  all_lessons_complete?: boolean;
  certificate_issued_at?: string | null;
  cec_submission_status?: string | null;
  cec_submitted_at?: string | null;
  description?: string | null;
  category?: string | null;
  /** Registry-approved CEC hours only; null when the course is not CEC-approved. */
  cec_hours?: number | null;
  lessons_total?: number;
  lessons_completed?: number;
}

export interface LearnerDashboardSummary {
  enrollments: EnrollmentDto[];
  counts: {
    total: number;
    active: number;
    completed: number;
  };
  /** Sum of `cecHours` on courses the learner has completed (when set on course rows). */
  cecHoursFromCompleted: number;
  /** Sum of `durationHours` across all enrolled courses (catalog metadata). */
  totalCatalogHours: number;
}

export function normalizeEnrollmentStatus(raw: string): 'completed' | 'active' | 'other' {
  const s = raw.toLowerCase().trim();
  if (s === 'completed' || s === 'complete') return 'completed';
  if (
    s === 'active' ||
    s === 'enrolled' ||
    s === 'in_progress' ||
    s === 'in progress' ||
    s === 'started'
  ) {
    return 'active';
  }
  return 'other';
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'object' && v !== null && 'toString' in v) {
    const n = Number(String((v as { toString: () => string }).toString()));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapEnrollmentRow(
  e: {
    id: string;
    studentId: string;
    courseId: string;
    status: string;
    enrolledAt: Date;
    lastAccessedLessonId: string | null;
    completedAt: Date | null;
    firstCompletedAt: Date | null;
    certificateIssuedAt: Date | null;
    course: {
      title: string;
      slug: string;
      thumbnailUrl: string | null;
      durationHours: unknown;
      description?: string | null;
      shortDescription?: string | null;
      category?: string | null;
      modules: { lessons: { id: string; title: string }[] }[];
    };
  },
  progressByLesson: Map<string, { completed: boolean; lastAccessedAt?: Date | null }>,
  cecSubmission?: { status: string; sent_at: string | null } | null
): EnrollmentDto {
  const lessonIds: string[] = [];
  const lessonTitleById = new Map<string, string>();
  for (const m of e.course.modules) {
    for (const l of m.lessons) {
      lessonIds.push(l.id);
      lessonTitleById.set(l.id, l.title);
    }
  }

  const total = lessonIds.length;
  let completed = 0;
  for (const id of lessonIds) {
    if (progressByLesson.get(id)?.completed === true) completed += 1;
  }

  const allLessonsComplete = total > 0 && completed >= total;
  const completionPercentage =
    total === 0
      ? normalizeEnrollmentStatus(e.status) === 'completed'
        ? 100
        : 0
      : Math.min(100, Math.round((completed / total) * 100));

  const lastId = e.lastAccessedLessonId && lessonTitleById.has(e.lastAccessedLessonId) ? e.lastAccessedLessonId : null;
  const lastTitle = lastId ? (lessonTitleById.get(lastId) ?? null) : null;

  let lastActivity: Date | null = null;
  for (const id of lessonIds) {
    const at = progressByLesson.get(id)?.lastAccessedAt;
    if (at && (!lastActivity || at > lastActivity)) lastActivity = at;
  }

  const credit = resolveCourseCredit({ slug: e.course.slug, enrollment: e, use: 'certificate' });

  return {
    id: e.id,
    course_id: e.courseId,
    course_title: e.course.title,
    course_slug: e.course.slug,
    // The server decides completion (lessons AND required assessments, GP-432). Never promote an
    // enrolment to "completed" here because its lessons are done (GP-769).
    status: e.status,
    enrolled_at: e.enrolledAt.toISOString(),
    completion_percentage: allLessonsComplete ? 100 : completionPercentage,
    thumbnail_url: normalizePublicAssetUrl(e.course.thumbnailUrl),
    last_lesson_id: lastId,
    last_lesson_title: lastTitle,
    last_activity_at: lastActivity?.toISOString() ?? e.enrolledAt.toISOString(),
    // The completion the hours below were earned by, once the enrolment is completed.
    completed_at: e.completedAt ? credit.completedDay : null,
    all_lessons_complete: allLessonsComplete,
    certificate_issued_at: e.certificateIssuedAt?.toISOString() ?? null,
    cec_submission_status: cecSubmission?.status ?? null,
    cec_submitted_at: cecSubmission?.sent_at ?? null,
    description: e.course.shortDescription?.trim() || e.course.description?.trim() || null,
    category: e.course.category ?? null,
    cec_hours: credit.earnedHours ?? credit.offeredHours,
    lessons_total: total,
    lessons_completed: completed,
  };
}

export async function getEnrollmentsForStudent(userId: string): Promise<EnrollmentDto[]> {
  const summary = await getLearnerDashboardSummary(userId);
  return summary?.enrollments ?? [];
}

export async function getLearnerDashboardSummary(
  userId: string
): Promise<LearnerDashboardSummary | null> {
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }

  try {
    const rows = await prisma.lmsEnrollment.findMany({
      where: { studentId: userId, status: { in: [...ACCESS_GRANTING_STATUS_LIST] } },
      take: 200,
      include: {
        course: {
          select: {
            title: true,
            slug: true,
            durationHours: true,
            thumbnailUrl: true,
            description: true,
            shortDescription: true,
            category: true,
            modules: {
              select: {
                lessons: { select: { id: true, title: true } },
              },
            },
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });

    const allLessonIds = rows.flatMap((e) =>
      e.course.modules.flatMap((m) => m.lessons.map((l) => l.id))
    );

    const progressRows =
      allLessonIds.length === 0
        ? []
        : await prisma.lmsLessonProgress.findMany({
            where: { studentId: userId, lessonId: { in: allLessonIds } },
            select: { lessonId: true, completed: true, lastAccessedAt: true },
          });

    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    let cecByEnrollment = new Map<string, { status: string; sent_at: string | null }>();
    try {
      cecByEnrollment = await getCecSubmissionsByEnrollmentIds(rows.map((r) => r.id));
    } catch (err) {
      console.warn('[learner-dashboard-data] CEC submissions unavailable', err);
    }

    const enrollments = rows.map((r) =>
      mapEnrollmentRow(r, progressByLesson, cecByEnrollment.get(r.id) ?? null)
    );

    let active = 0;
    let completed = 0;
    let cecHoursFromCompleted = 0;
    let totalCatalogHours = 0;

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const dto = enrollments[i];
      if (isEnrollmentCompleted(dto.status)) {
        completed += 1;
        // REGISTRY-ONLY, FAIL-CLOSED (GP-498). This CEC total is shown on the learner
        // dashboard — it must never sum the stale WP-import `cecHours`. Registry approval only
        // (by slug); an unapproved course adds 0.
        cecHoursFromCompleted +=
          resolveCourseCredit({ slug: r.course.slug, enrollment: r, use: 'certificate' })
            .earnedHours ?? 0;
      } else if (normalizeEnrollmentStatus(dto.status) === 'active') {
        active += 1;
      }
      const dur = toNumber(r.course.durationHours);
      if (dur !== null) totalCatalogHours += dur;
    }

    return {
      enrollments,
      counts: {
        total: rows.length,
        active,
        completed,
      },
      cecHoursFromCompleted,
      totalCatalogHours,
    };
  } catch (err) {
    console.error('[learner-dashboard-data]', err);
    return null;
  }
}

/** Best “continue where you left off” target for the student dashboard hero. */
export type ResumeSnapshot = {
  course_slug: string;
  course_title: string;
  lesson_id: string;
  lesson_title: string;
  /** Deep link into LearnCourseShell (`?lesson=`). */
  resume_href: string;
  last_accessed_at: string;
  course_description: string | null;
  lesson_index: number;
  lesson_total: number;
};

export async function getResumeSnapshotForStudent(userId: string): Promise<ResumeSnapshot | null> {
  if (!process.env.DATABASE_URL?.trim()) return null;

  try {
    const rows = await prisma.lmsEnrollment.findMany({
      where: { studentId: userId, status: { in: [...ACCESS_GRANTING_STATUS_LIST] } },
      take: 200,
      include: {
        course: {
          select: {
            title: true,
            slug: true,
            description: true,
            shortDescription: true,
            modules: {
              orderBy: { orderIndex: 'asc' },
              select: {
                lessons: { orderBy: { orderIndex: 'asc' }, select: { id: true, title: true } },
              },
            },
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });

    const accessibleRows = rows.filter((row) => isEnrolmentAccessAllowed(row.status));
    const lessonMeta = new Map<
      string,
      {
        title: string;
        courseSlug: string;
        courseTitle: string;
        courseDescription: string | null;
        lessonIndex: number;
        lessonTotal: number;
      }
    >();
    const allLessonIds: string[] = [];
    for (const e of accessibleRows) {
      const slug = e.course.slug;
      const title = e.course.title;
      const desc = e.course.shortDescription?.trim() || e.course.description?.trim() || null;
      const flat = e.course.modules.flatMap((m) => m.lessons);
      flat.forEach((l, i) => {
        allLessonIds.push(l.id);
        lessonMeta.set(l.id, {
          title: l.title,
          courseSlug: slug,
          courseTitle: title,
          courseDescription: desc,
          lessonIndex: i + 1,
          lessonTotal: flat.length,
        });
      });
    }

    if (allLessonIds.length === 0) return null;

    const progressRows = await prisma.lmsLessonProgress.findMany({
      where: { studentId: userId, lessonId: { in: allLessonIds } },
      select: { lessonId: true, completed: true, lastAccessedAt: true },
    });
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    type Best = { lessonId: string; at: Date };
    let global: Best | null = null;

    for (const e of accessibleRows) {
      const lessonIds = e.course.modules.flatMap((m) => m.lessons.map((l) => l.id));
      if (lessonIds.length === 0) continue;

      let completed = 0;
      for (const id of lessonIds) {
        if (progressByLesson.get(id)?.completed === true) completed += 1;
      }
      const allDone = lessonIds.length > 0 && completed >= lessonIds.length;
      if (allDone) continue;

      let bestLocal: Best | null = null;
      for (const id of lessonIds) {
        const p = progressByLesson.get(id);
        const at = p?.lastAccessedAt ?? null;
        if (!at) continue;
        if (!bestLocal || at > bestLocal.at) bestLocal = { lessonId: id, at };
      }

      if (!bestLocal && e.lastAccessedLessonId) {
        const id = e.lastAccessedLessonId;
        if (lessonIds.includes(id)) {
          bestLocal = { lessonId: id, at: new Date(0) };
        }
      }

      if (!bestLocal) continue;

      // GP-829: recency picks the course, not the lesson. Resume at the first lesson in course
      // order that is not finished, so a just-finished or re-read lesson is never the target.
      // allDone is false here, so an unfinished lesson always exists.
      const firstUnfinished = lessonIds.find((id) => progressByLesson.get(id)?.completed !== true);
      if (firstUnfinished) bestLocal = { lessonId: firstUnfinished, at: bestLocal.at };

      if (!global || bestLocal.at > global.at) global = bestLocal;
    }

    if (!global) return null;

    const meta = lessonMeta.get(global.lessonId);
    if (!meta) return null;

    return {
      course_slug: meta.courseSlug,
      course_title: meta.courseTitle,
      lesson_id: global.lessonId,
      lesson_title: meta.title,
      resume_href: `/dashboard/learn/${encodeURIComponent(meta.courseSlug)}?lesson=${encodeURIComponent(global.lessonId)}`,
      last_accessed_at: global.at.toISOString(),
      course_description: meta.courseDescription,
      lesson_index: meta.lessonIndex,
      lesson_total: meta.lessonTotal,
    };
  } catch (err) {
    console.error('[resume-snapshot]', err);
    return null;
  }
}
