import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { EnrolButton } from '@/components/lms/EnrolButton';
import { IicrcDisclaimer } from '@/components/lms/IicrcDisclaimer';
import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';
import { MEMBER_COURSE_INCLUDED_LABEL } from '@/lib/lms/member-catalogue-ux';
import { getCurrentCecApproval } from '@/lib/seed/cec-approvals';
import { courseEnrolPath } from '@/lib/seo/enrol-links';
import { serializeJsonLd } from '@/lib/seo/json-ld';
import { hasPublicCoursePage } from '@/lib/seo/public-course-page';
import { getEntitlements } from '@/lib/server/entitlements';
import { getPublishedCourseDetailBySlugFromDatabase } from '@/lib/server/public-courses-list';
import { getServerSessionClaims } from '@/lib/server/session-server';

export const dynamic = 'force-dynamic';

async function loadCourse(slug: string) {
  if (!process.env.DATABASE_URL?.trim()) return null;
  try {
    const course = await getPublishedCourseDetailBySlugFromDatabase(slug);
    if (!course || !hasPublicCoursePage(course)) return null;
    return course;
  } catch (error) {
    console.error('[enrol] course read failed', error);
    return null;
  }
}

function priceLabel(priceAud: string, isFree: boolean): string {
  const price = Number(priceAud);
  if (isFree || price === 0) return 'Free';
  if (!Number.isFinite(price)) return 'See course';
  return `$${Number.isInteger(price) ? price : price.toFixed(2)} AUD`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const course = await loadCourse(slug);
  if (!course) return { title: 'Course not found' };
  return {
    title: `Enrol in ${course.title}`,
    description: `Enrol in ${course.title}. ${priceLabel(course.price_aud, course.is_free)}. Opens the CARSI checkout for this course.`,
    alternates: { canonical: courseEnrolPath(course.slug) },
  };
}

export default async function CourseEnrolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = await loadCourse(slug);
  if (!course) notFound();

  const siteUrl = getPublicSiteUrl();
  const enrolUrl = `${siteUrl}${courseEnrolPath(course.slug)}`;
  const courseUrl = `${siteUrl}/courses/${course.slug}`;
  const price = course.is_free ? 0 : Number(course.price_aud);
  const claims = await getServerSessionClaims();
  const entitlements =
    claims && process.env.DATABASE_URL?.trim()
      ? await getEntitlements(claims.sub)
      : { hasActiveMembership: false };
  const memberCoversCourse = entitlements.hasActiveMembership && !course.is_free && !(price === 0);
  const approval = getCurrentCecApproval(course.slug);
  const offer = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name: `Enrol in ${course.title}`,
    url: enrolUrl,
    priceCurrency: 'AUD',
    ...(Number.isFinite(price) && price >= 0 ? { price: Number(price.toFixed(2)) } : {}),
    availability: 'https://schema.org/InStock',
    itemOffered: {
      '@type': 'Course',
      name: course.title,
      url: courseUrl,
      provider: { '@id': 'https://carsi.com.au/#organization' },
    },
  };

  return (
    <section className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(offer) }}
      />
      <div className={`${PUBLIC_SHELL_INNER_CLASS} max-w-xl py-16 md:py-20`}>
        <p className={LANDING_EYEBROW_CLASS}>Enrol</p>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950">
          Enrol in {course.title}
        </h1>
        <p className={`mt-5 ${LANDING_LEAD_CLASS}`}>
          {memberCoversCourse ? (
            <>
              <span className="font-semibold text-[#146fc2]">{MEMBER_COURSE_INCLUDED_LABEL}</span>.
              Enrol to add this course to your learning — no extra payment.
            </>
          ) : (
            <>
              {priceLabel(course.price_aud, course.is_free)}. This page starts the same checkout as
              the course page.
            </>
          )}
        </p>
        {approval && approval.expiresAt ? (
          <p className="mt-4 text-sm text-slate-700">
            {APPROVED_FOR_IICRC_CECS}: {approval.approvedHours}{' '}
            {approval.approvedHours === 1 ? 'hour' : 'hours'}, until{' '}
            {approval.expiresAt.slice(0, 10)}.
          </p>
        ) : null}
        <IicrcDisclaimer slug={course.slug} className="mt-6" />
        <div className="mt-8 max-w-sm">
          <EnrolButton
            slug={course.slug}
            priceAud={Number.isFinite(price) ? price : 0}
            isFree={course.is_free || price === 0}
            catalogueIncluded={memberCoversCourse}
            prerequisites={course.prerequisites ?? []}
          />
        </div>
        <p className="mt-6 text-sm text-slate-600">
          <Link href={`/courses/${course.slug}`} className="font-semibold text-[#146fc2] underline">
            Course details
          </Link>
        </p>
      </div>
    </section>
  );
}
