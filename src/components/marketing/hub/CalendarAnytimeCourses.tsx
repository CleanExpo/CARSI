import { ChevronDown } from 'lucide-react';
import Link from 'next/link';

import { PageSection, PANEL_BODY, PANEL_TITLE } from '@/components/marketing/page/PageSection';

export type CalendarCourseRow = {
  slug: string;
  title: string;
  href: string;
  summary: string | null;
  topic: string;
  availability: string;
  isFree: boolean;
  priceLabel: string | null;
};

export function CalendarAnytimeCourses({
  topics,
  courseCount,
}: {
  topics: { topic: string; courses: CalendarCourseRow[] }[];
  courseCount: number;
}) {
  if (topics.length === 0) return null;

  return (
    <PageSection
      id="carsi-courses"
      headingId="carsi-courses-heading"
      title="CARSI Australian courses"
      lead={`Self-paced training you can start any time. ${courseCount} course${courseCount === 1 ? '' : 's'} produced for Australian standards, voltages and units.`}
    >
      <div className="border-t border-slate-300">
        {topics.map(({ topic, courses }, index) => (
          <details key={topic} open={index === 0} className="group border-b border-slate-300">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none [&::-webkit-details-marker]:hidden">
              <h3 className={`transition-colors hover:text-[#146fc2] md:text-3xl ${PANEL_TITLE}`}>
                {topic}
              </h3>
              <span className="flex shrink-0 items-center gap-4 text-[15px] text-slate-600">
                {courses.length} course{courses.length === 1 ? '' : 's'}
                <ChevronDown
                  className="h-6 w-6 text-[#146fc2] transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden
                />
              </span>
            </summary>
            <ul className="pb-8">
              {courses.map((course) => (
                <li key={course.slug} className="border-t border-slate-200">
                  <Link
                    href={course.href}
                    className="group/row grid gap-2 py-5 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none sm:grid-cols-[1fr_auto] sm:items-baseline sm:gap-10"
                  >
                    <span>
                      <span className="block text-lg font-semibold text-slate-950 group-hover/row:text-[#146fc2]">
                        {course.title}
                      </span>
                      {course.summary ? (
                        <span className={`mt-1 block max-w-3xl ${PANEL_BODY}`}>
                          {course.summary}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-sm text-slate-600">
                        {course.availability}
                      </span>
                    </span>
                    <span className="text-lg font-semibold text-[#146fc2]">
                      {course.isFree ? 'Free' : (course.priceLabel ?? 'Open')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </PageSection>
  );
}
