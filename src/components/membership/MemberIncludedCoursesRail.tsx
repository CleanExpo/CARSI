import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { CourseBrowseProvider } from '@/components/lms/CourseBrowseContext';
import { CourseCard } from '@/components/lms/CourseCard';
import type { CourseListItem } from '@/lib/course-list-item';
import type { MemberCatalogueSnapshot } from '@/types/member-catalogue-snapshot';

type Props = {
  snapshot: MemberCatalogueSnapshot;
  enrolledSlugs: string[];
};

export function MemberIncludedCoursesRail({ snapshot, enrolledSlugs }: Props) {
  const courses = snapshot.featured;
  if (courses.length === 0) return null;

  return (
    <section className="w-full" aria-labelledby="member-included-courses-heading">
      <div className="mb-5 flex items-end justify-between gap-6">
        <div>
          <h2
            id="member-included-courses-heading"
            className="text-[1.4rem] font-semibold tracking-tight text-slate-950"
          >
            Included for you
          </h2>
          <p className="mt-1 text-[14px] text-slate-500">
            Enrol at no extra cost — pick a course and start learning today.
          </p>
        </div>
        <Link
          href="/dashboard/courses"
          className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-slate-500 transition hover:text-[#146fc2]"
        >
          View full catalogue
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
      <CourseBrowseProvider
        courseLinkBase="/dashboard/courses"
        enrolledSlugs={enrolledSlugs}
        membershipIncludesCatalogue
      >
        <ul className="grid w-full items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course: CourseListItem, index) => (
            <li key={course.id}>
              <CourseCard course={course} variant="premium" priorityImage={index < 3} />
            </li>
          ))}
        </ul>
      </CourseBrowseProvider>
    </section>
  );
}
