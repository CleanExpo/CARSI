import { HeroScene } from '@/components/marketing/scene/PageScene';
import type { Metadata } from 'next';
import Link from 'next/link';

import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { FAQSchema, ItemListSchema } from '@/components/seo';
import { courseDurationIso } from '@/lib/course-duration-label';
import type { CourseListItem } from '@/lib/course-list-item';
import { getBackendOrigin, getPublicSiteUrl } from '@/lib/env/public-url';
import { courseEnrolPath } from '@/lib/seo/enrol-links';
import { cecHoursAustraliaFaqs } from '@/lib/seo/answer-engine';
import { hasPublicCoursePage } from '@/lib/seo/public-course-page';
import { selectCurrentCecCourses } from '@/lib/seed/cec-approvals';
import { getPublishedCourseListItemsFromDatabase } from '@/lib/server/public-courses-list';
import { CARSI_PROVIDER_STATUS, IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';

/**
 * Answers "where can I get IICRC CEC hours online in Australia?" from the
 * approvals registry and the published catalogue. Hours and expiry come only
 * from that registry. A failed catalogue read says so, rather than "none".
 */
export const dynamic = 'force-dynamic';

const PAGE_PATH = '/iicrc-cec-hours-online-australia';

export const metadata: Metadata = {
  title: 'Where can I get IICRC CEC hours online in Australia?',
  description:
    'Published CARSI courses with an IICRC CEC approval in force today: hours, price, approval expiry and an enrolment link for each. Self-paced, online, in Australia.',
  alternates: { canonical: PAGE_PATH },
};

async function getPublishedCourses(): Promise<{ items: CourseListItem[]; available: boolean }> {
  if (process.env.DATABASE_URL?.trim()) {
    try {
      const items = await getPublishedCourseListItemsFromDatabase();
      if (items.length > 0) return { items, available: true };
    } catch (error) {
      console.error('[iicrc-cec-hours] Failed to load published courses from database', error);
    }
  }
  try {
    const res = await fetch(`${getBackendOrigin()}/api/lms/courses`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { items: [], available: false };
    const data = await res.json();
    const items: CourseListItem[] = data.items ?? [];
    return { items, available: items.length > 0 };
  } catch {
    return { items: [], available: false };
  }
}

function priceOf(course: CourseListItem): number | undefined {
  if (course.is_free) return 0;
  const price = Number(course.price_aud);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

function formatPrice(price: number | undefined): string {
  if (price === undefined) return 'See course';
  if (price === 0) return 'Free';
  return `$${Number.isInteger(price) ? price : price.toFixed(2)} AUD`;
}

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default async function IicrcCecHoursAustraliaPage() {
  const siteUrl = getPublicSiteUrl();
  const catalogue = await getPublishedCourses();
  const rows = selectCurrentCecCourses(catalogue.items.filter(hasPublicCoursePage));
  const expiries = rows.map((row) => row.expiresAt.slice(0, 10)).sort();
  const faqs = cecHoursAustraliaFaqs({
    available: catalogue.available,
    approvedCount: rows.length,
    earliestExpiry: expiries[0] ?? null,
    latestExpiry: expiries[expiries.length - 1] ?? null,
  });

  return (
    <>
      {catalogue.available && rows.length > 0 ? (
        <ItemListSchema
          name="Where to get IICRC CEC hours online in Australia"
          description="Published CARSI courses with a current IICRC CEC approval, with price and enrolment."
          itemType="Course"
          items={rows.map(({ course }) => {
            const price = priceOf(course);
            return {
              name: course.title,
              url: `${siteUrl}/courses/${course.slug}`,
              offerUrl: `${siteUrl}${courseEnrolPath(course.slug)}`,
              description: course.short_description ?? course.title,
              price,
              duration: courseDurationIso(course),
              isFree: price === 0,
            };
          })}
        />
      ) : null}

      <section className="border-b border-slate-200/70 bg-white">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} py-16 md:py-20`}>
          <p className={LANDING_EYEBROW_CLASS}>IICRC Continuing Education Credits</p>
          <h1 className="mt-3 max-w-3xl font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950 md:text-[3rem]">
            Where can I get IICRC CEC hours online in Australia?
          </h1>
          <p className={`mt-5 max-w-2xl text-pretty ${LANDING_LEAD_CLASS}`}>
            {CARSI_PROVIDER_STATUS} CARSI is in Australia, and the courses below are self-paced and
            online. Each one has an IICRC approval for the CEC hours shown, until the expiry date
            shown. Those hours go toward the continuing education an existing IICRC certificate
            holder needs. They are not IICRC certification. CARSI is an {IICRC_APPROVED_CEC_PROVIDER}.
          </p>
        </div>
        <HeroScene scene="renewal" compact />
      </section>

      <section aria-label="Courses with current IICRC CEC approval" className="bg-[#fafbfc] py-12 md:py-16">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          {rows.length === 0 ? (
            <p className="text-sm text-slate-600">
              {catalogue.available
                ? 'No published CARSI course has an IICRC CEC approval in force right now.'
                : 'The list is not available right now.'}{' '}
              <Link href="/courses" className="font-semibold text-[#146fc2] underline">
                Browse all courses
              </Link>
              .
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Published CARSI courses with a current IICRC CEC approval, with hours, price,
                  expiry and enrolment
                </caption>
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">Course</th>
                    <th scope="col" className="px-4 py-3">IICRC CEC hours</th>
                    <th scope="col" className="px-4 py-3">Price</th>
                    <th scope="col" className="px-4 py-3">Approval valid until</th>
                    <th scope="col" className="px-4 py-3">Enrol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map(({ course, approvedHours, expiresAt }) => (
                    <tr key={course.slug}>
                      <td className="px-4 py-3">
                        <Link
                          href={`/courses/${course.slug}`}
                          className="font-medium text-[#146fc2] underline decoration-[#146fc2]/25 underline-offset-4"
                        >
                          {course.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-900">{approvedHours}</td>
                      <td className="px-4 py-3 text-slate-900">{formatPrice(priceOf(course))}</td>
                      <td className="px-4 py-3 text-slate-600">{formatExpiry(expiresAt)}</td>
                      <td className="px-4 py-3">
                        <Link
                          href={courseEnrolPath(course.slug)}
                          className="font-semibold text-[#146fc2] underline"
                        >
                          Enrol
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {catalogue.available ? (
            <p className="mt-6 text-xs text-slate-500">
              Courses not listed here show no CEC hours. The same courses are also on the{' '}
              <Link href="/iicrc-cec-courses" className="font-semibold text-[#146fc2] underline">
                approvals list
              </Link>
              .
            </p>
          ) : null}
        </div>
      </section>
      {catalogue.available ? <FAQSchema questions={faqs} /> : null}
      <HomeFaqSection
        faqs={faqs}
        title="IICRC CEC hours online in Australia"
        lead="What is available from CARSI today, and what an approval means."
      />
    </>
  );
}
