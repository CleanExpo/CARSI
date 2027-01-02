'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { AnimatedCard } from '@/components/landing/AnimatedHero';
import {
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { CourseBrowseProvider } from '@/components/lms/CourseBrowseContext';
import { CoursePhotoCard } from '@/components/lms/CoursePhotoCard';
import { courseListPhotos } from '@/lib/marketing/course-photo';
import { BUTTON_BLUE, DISPLAY_XL } from '@/components/marketing/buttons';
import type { CourseListItem } from '@/lib/course-list-item';

interface HomeFeaturedCoursesSectionProps {
  courses: CourseListItem[];
  courseCountLabel?: string;
}

/** Three real courses from the live catalogue. Renders nothing when the catalogue cannot be read. */
export function HomeFeaturedCoursesSection({
  courses,
  courseCountLabel,
}: HomeFeaturedCoursesSectionProps) {
  if (courses.length === 0) return null;
  const photos = courseListPhotos(courses);

  return (
    <section
      aria-labelledby="home-featured-courses-heading"
      className="bg-[#f1f5fa] py-20 md:py-32"
    >
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <div className="mb-12 flex flex-col gap-8 md:mb-16 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2
              id="home-featured-courses-heading"
              className={`max-w-[16ch] text-slate-950 ${DISPLAY_XL}`}
            >
              The courses working crews start with
            </h2>
            <p className={`mt-5 max-w-xl text-pretty ${LANDING_LEAD_CLASS} text-slate-600`}>
              Self-paced training you can begin tonight and finish around the roster. Filter by
              discipline, level, or outcome
              {courseCountLabel ? ` across ${courseCountLabel} published courses` : ''}.
            </p>
          </div>
          <Link href="/courses" className={`shrink-0 ${BUTTON_BLUE}`}>
            View all courses
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <CourseBrowseProvider courseLinkBase="/courses">
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
            {courses.map((course, i) => (
              <AnimatedCard key={course.id} index={i}>
                <CoursePhotoCard course={course} photo={photos[i]} />
              </AnimatedCard>
            ))}
          </div>
        </CourseBrowseProvider>
      </div>
    </section>
  );
}
