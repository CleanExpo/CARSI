import { notFound, redirect } from 'next/navigation';

import { CourseDetailOutline } from '@/components/lms/CourseDetailOutline';
import { CourseFormattedBody } from '@/components/lms/CourseFormattedBody';
import { CourseReviews } from '@/components/lms/CourseReviews';
import { DashboardCourseDetailHero } from '@/components/lms/DashboardCourseDetailHero';
import { DashboardCourseEnrolAside } from '@/components/lms/DashboardCourseEnrolAside';
import { isLmsClaimsAllowedAdminPanel } from '@/lib/admin/admin-panel-access';
import { courseDetailPrimaryAction } from '@/lib/learner-course-cta';
import { courseDetail } from '@/lib/lms/dashboard-course-detail-ui';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';
import { MEMBER_COURSE_DETAIL_HINT } from '@/lib/lms/member-catalogue-ux';
import { isOnboardingCourse } from '@/lib/onboarding/enterprise';
import { getOnboardingLearnPath } from '@/lib/onboarding/navigation';
import { findEnrolledCoursePrerequisiteBlock } from '@/lib/server/course-prerequisites';
import { getEntitlements } from '@/lib/server/entitlements';
import { getEnrollmentsForStudent } from '@/lib/server/learner-dashboard-data';
import { getServerSessionClaims } from '@/lib/server/session-server';
import { generateMetadata, getCourse } from '../../../../(public)/courses/[slug]/page';

export { generateMetadata };

export const dynamic = 'force-dynamic';

export default async function DashboardCourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const normalizedSlug = slug.trim().toLowerCase();

  if (isOnboardingCourse({ slug: normalizedSlug })) {
    redirect(`/dashboard/onboarding/${normalizedSlug}`);
  }

  const course = await getCourse(normalizedSlug);
  if (!course) notFound();

  if (isOnboardingCourse({ slug: course.slug, category: course.category })) {
    redirect(`/dashboard/onboarding/${course.slug}`);
  }

  const claims = await getServerSessionClaims();
  const enrollments =
    claims && process.env.DATABASE_URL?.trim() ? await getEnrollmentsForStudent(claims.sub) : [];
  const enrollment = enrollments.find((e) => e.course_slug === course.slug) ?? null;
  const completed = isEnrollmentCompleted(enrollment?.status);
  const action = courseDetailPrimaryAction({
    enrolled: Boolean(enrollment),
    percent: enrollment?.completion_percentage ?? 0,
    completed,
  });
  const prerequisiteBlock =
    claims && enrollment && (course.prerequisites?.length ?? 0) > 0
      ? await findEnrolledCoursePrerequisiteBlock({
          userId: claims.sub,
          isAdmin: () => isLmsClaimsAllowedAdminPanel(claims),
          courseId: enrollment.course_id,
        }).catch(() => null)
      : null;
  const learnHref = enrollment?.last_lesson_id
    ? getOnboardingLearnPath(course.slug, enrollment.last_lesson_id)
    : getOnboardingLearnPath(course.slug);
  const priceNum = parseFloat(course.price_aud);
  const entitlements =
    claims && process.env.DATABASE_URL?.trim()
      ? await getEntitlements(claims.sub)
      : { hasActiveMembership: false };
  const memberCoversCourse =
    entitlements.hasActiveMembership && !course.is_free && !(priceNum === 0);
  const description = course.short_description ?? course.description?.slice(0, 280) ?? null;
  const syllabus = (course.syllabus ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessons.map((l) => ({ id: l.id, title: l.title })),
  }));

  const priceLabel = course.is_free || priceNum === 0 ? 'Free' : `$${priceNum.toFixed(0)}`;
  const statusHint =
    memberCoversCourse && action === 'enrol'
      ? MEMBER_COURSE_DETAIL_HINT
      : action === 'enrol'
        ? 'Enrol to start this course.'
        : action === 'start'
          ? 'Enrolled. Not started.'
          : action === 'continue'
            ? `${enrollment?.completion_percentage ?? 0}% complete`
            : 'Course completed';

  return (
    <main className={`${courseDetail.page} space-y-8 px-4 sm:px-6 lg:px-10`}>
      <DashboardCourseDetailHero
        title={course.title}
        description={description}
        thumbnailUrl={course.thumbnail_url ?? null}
        cecHours={course.cec_hours}
        durationHours={course.duration_hours}
        lessonCount={course.lesson_count}
        moduleCount={course.module_count ?? syllabus.length}
        level={course.level}
        category={course.category}
        isFree={course.is_free || priceNum === 0}
        memberIncluded={memberCoversCourse}
      />

      <div className="grid w-full gap-8 xl:grid-cols-[minmax(0,1fr)_min(100%,19rem)] xl:items-start">
        <div className="min-w-0 space-y-10">
          {course.description ? (
            <section className={courseDetail.section}>
              <h2 className={courseDetail.sectionTitle}>About this course</h2>
              <div className="mt-5 max-w-none text-slate-700">
                <CourseFormattedBody text={course.description} tone="light" layout="article" />
              </div>
            </section>
          ) : null}

          <CourseDetailOutline
            slug={course.slug}
            syllabus={syllabus}
            enrolled={Boolean(enrollment)}
          />

          <section id="reviews" className={`${courseDetail.section} scroll-mt-24`}>
            <CourseReviews slug={course.slug} />
          </section>
        </div>

        <DashboardCourseEnrolAside
          memberCoversCourse={memberCoversCourse}
          priceLabel={priceLabel}
          statusHint={statusHint}
          action={action}
          learnHref={learnHref}
          slug={course.slug}
          priceNum={priceNum}
          isFree={course.is_free}
          catalogueIncluded={memberCoversCourse}
          prerequisites={course.prerequisites}
          prerequisiteBlock={prerequisiteBlock}
          completionPercent={enrollment?.completion_percentage ?? 0}
        />
      </div>
    </main>
  );
}
