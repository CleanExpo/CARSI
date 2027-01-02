'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { useCourseBrowseBase } from '@/components/lms/CourseBrowseContext';
import { CoursePhoto } from '@/components/lms/CoursePhoto';
import { COURSE_CTA_EVENT } from '@/lib/analytics/carsi-events';
import { formatCecCountLabel } from '@/lib/cec-display';
import { courseDurationLabel } from '@/lib/course-duration-label';
import type { CourseListItem } from '@/lib/course-list-item';
import { catalogueCourseCta } from '@/lib/learner-course-cta';
import { isOnboardingCourse, ONBOARDING_BRAND } from '@/lib/onboarding/enterprise';
import { resolveDashboardCourseHref } from '@/lib/onboarding/navigation';

/** Public catalogue card: the photo, the title once, then what it costs and how long it takes. */
export function CoursePhotoCard({
  course,
  photo,
  eager,
}: {
  course: CourseListItem;
  photo?: string;
  eager?: boolean;
}) {
  const { courseLinkBase } = useCourseBrowseBase();
  const price = Number(course.price_aud);
  const isFree = course.is_free === true || price === 0;
  const title = isOnboardingCourse({ slug: course.slug, category: course.category })
    ? course.title.replace(`${ONBOARDING_BRAND} — `, '')
    : course.title;
  const cec = formatCecCountLabel(course.cec_hours);
  const facts = [
    course.level,
    courseDurationLabel(course.duration_hours, course.duration_estimate),
    course.lesson_count
      ? `${course.lesson_count} lesson${course.lesson_count === 1 ? '' : 's'}`
      : null,
  ].filter(Boolean);

  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-200">
        <CoursePhoto course={course} fallback={photo} eager={eager} />
        <span
          className={`absolute top-4 left-4 rounded-full px-3.5 py-1.5 text-sm font-semibold tabular-nums ${
            isFree ? 'bg-[#ffb224] text-[#071426]' : 'bg-white text-slate-950'
          }`}
        >
          {isFree ? 'Free' : `$${price.toFixed(0)}`}
        </span>
        {cec ? (
          <span className="absolute top-4 right-4 rounded-full bg-[#071426]/85 px-3.5 py-1.5 text-sm font-semibold text-white">
            {cec}
          </span>
        ) : null}
        <span
          className="absolute right-4 bottom-4 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-white text-[#071426] opacity-0 transition duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
          aria-hidden
        >
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </div>
      <h3 className="mt-5 font-[family-name:var(--font-display)] text-xl leading-snug font-semibold tracking-[-0.01em] text-balance text-slate-950">
        <Link
          href={resolveDashboardCourseHref({
            slug: course.slug,
            category: course.category,
            courseLinkBase,
          })}
          aria-label={`${catalogueCourseCta(false)}: ${course.title}`}
          data-carsi-event={COURSE_CTA_EVENT}
          data-carsi-context={`catalogue:${course.slug}`}
          className="transition-colors group-hover:text-[#146fc2] after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#146fc2] focus-visible:after:ring-offset-4"
        >
          {title}
        </Link>
      </h3>
      {course.short_description ? (
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {course.short_description}
        </p>
      ) : null}
      {facts.length > 0 ? (
        <p className="mt-3 text-sm text-slate-600 first-letter:uppercase">{facts.join(' · ')}</p>
      ) : null}
    </article>
  );
}
