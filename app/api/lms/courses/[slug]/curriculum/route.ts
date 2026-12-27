import { NextRequest, NextResponse } from 'next/server';

import { projectLearnerCourseMeta } from '@/lib/lms/learner-course-meta';
import { isOnboardingCourse, parseOnboardingMeta } from '@/lib/onboarding/enterprise';
import { prisma } from '@/lib/prisma';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { shouldStaffAutoEnrol } from '@/lib/server/carsi-workshop-access';
import {
  isPrerequisiteNotMetError,
  prerequisiteBlockBody,
} from '@/lib/server/course-prerequisites';
import { isEnrolmentAccessAllowed } from '@/lib/server/enrollment-access';
import {
  enrollStudentInCourse,
  ensureAdminEnrollmentForCourse,
} from '@/lib/server/enrollment-service';
import { getEntitlements } from '@/lib/server/entitlements';
import { getPublishedCourseForCheckout } from '@/lib/server/public-courses-list';
import { projectShortCourseDelivery } from '@/lib/server/short-course-profile';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';
import { getUpstreamBaseUrl } from '@/lib/server/upstream-api';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, ctx: Ctx) {
  const upstream = getUpstreamBaseUrl();
  if (upstream) {
    const { slug } = await ctx.params;
    const url = `${upstream.replace(/\/$/, '')}/api/lms/courses/${encodeURIComponent(slug)}/curriculum`;
    const res = await fetch(url, {
      headers: {
        authorization: request.headers.get('authorization') ?? '',
        cookie: request.headers.get('cookie') ?? '',
      },
      cache: 'no-store',
    });
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || 'application/json' },
    });
  }

  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) {
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ detail: 'Database not configured' }, { status: 503 });
  }

  const { slug: rawSlug } = await ctx.params;
  const slug = rawSlug.trim().toLowerCase();

  const course = await prisma.lmsCourse.findUnique({
    where: { slug },
    include: {
      modules: {
        orderBy: { orderIndex: 'asc' },
        include: {
          lessons: { orderBy: { orderIndex: 'asc' } },
        },
      },
      quizzes: { include: { questions: { orderBy: { orderIndex: 'asc' } } } },
    },
  });

  if (!course) {
    return NextResponse.json({ detail: 'Course not found' }, { status: 404 });
  }

  let enrollment = await prisma.lmsEnrollment.findUnique({
    where: {
      studentId_courseId: { studentId: claims.sub, courseId: course.id },
    },
  });

  // GP-737: a staff row in a no-access status (e.g. revoked) is reactivated too.
  if (
    (!enrollment || !isEnrolmentAccessAllowed(enrollment.status)) &&
    shouldStaffAutoEnrol(claims, course.slug)
  ) {
    await ensureAdminEnrollmentForCourse(claims, course.id);
    enrollment = await prisma.lmsEnrollment.findUnique({
      where: {
        studentId_courseId: { studentId: claims.sub, courseId: course.id },
      },
    });
  }

  // Allow-set (WS3 / P0-C): a revoked/refunded enrolment must not receive the
  // curriculum map (from which every lesson-content GET can be driven).
  if (!enrollment || !isEnrolmentAccessAllowed(enrollment.status)) {
    if (subscriptionsEnabled()) {
      const ent = await getEntitlements(claims.sub);
      const published = ent.hasActiveMembership ? await getPublishedCourseForCheckout(slug) : null;
      if (published) {
        try {
          await enrollStudentInCourse(claims, slug, `membership:${claims.sub}`);
          enrollment = await prisma.lmsEnrollment.findUnique({
            where: {
              studentId_courseId: { studentId: claims.sub, courseId: course.id },
            },
          });
        } catch (e) {
          if (isPrerequisiteNotMetError(e)) {
            return NextResponse.json(prerequisiteBlockBody(e.block), { status: 403 });
          }
          const msg = e instanceof Error ? e.message : String(e);
          if (msg === 'COURSE_NOT_SELF_ENROLABLE') {
            return NextResponse.json(
              { detail: 'This course is not available for self-enrolment.' },
              { status: 403 }
            );
          }
        }
      }
    }
    if (!enrollment || !isEnrolmentAccessAllowed(enrollment.status)) {
      return NextResponse.json(
        {
          detail: 'Not enrolled in this course',
          code: 'not_enrolled',
          enroll_path: '/api/lms/subscription/enroll',
        },
        { status: 403 }
      );
    }
  }

  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const progressRows =
    lessonIds.length === 0
      ? []
      : await prisma.lmsLessonProgress.findMany({
          where: { studentId: claims.sub, lessonId: { in: lessonIds } },
        });
  const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

  return NextResponse.json({
    course: {
      id: course.id,
      title: course.title,
      slug: course.slug,
      thumbnail_url: course.thumbnailUrl,
      category: course.category,
      is_onboarding: isOnboardingCourse({
        slug: course.slug,
        category: course.category,
        meta: course.meta,
      }),
      meta: parseOnboardingMeta(projectLearnerCourseMeta(course.meta)),
      delivery_profile: projectShortCourseDelivery(course),
    },
    enrollment_id: enrollment.id,
    resume_lesson_id:
      enrollment.lastAccessedLessonId && lessonIds.includes(enrollment.lastAccessedLessonId)
        ? enrollment.lastAccessedLessonId
        : null,
    modules: course.modules.map((mod) => ({
      id: mod.id,
      title: mod.title,
      order_index: mod.orderIndex,
      lessons: mod.lessons.map((les) => {
        const p = progressByLesson.get(les.id);
        return {
          id: les.id,
          title: les.title,
          order_index: les.orderIndex,
          content_type: les.contentType,
          is_preview: les.isPreview,
          completed: p?.completed === true,
        };
      }),
    })),
  });
}
