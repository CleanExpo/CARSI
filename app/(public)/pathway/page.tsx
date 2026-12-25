import type { Metadata } from 'next';
import Image from 'next/image';
import {
  LANDING_EYEBROW_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { courseSlugs, type PublishedOption } from '@/lib/marketing/pathway-planner';
import { hasPublicCoursePage } from '@/lib/seo/public-course-page';
import { prisma } from '@/lib/prisma';
import { lmsPublishedCourseWhere } from '@/lib/server/public-courses-list';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';
import { PathwayPlanner } from './PathwayPlanner';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Restoration training planner by role',
  description:
    'Choose your role, practise a restoration handover and compare one year of CARSI membership with your own external training budget.',
  alternates: { canonical: '/pathway' },
};

async function publishedOptions(): Promise<PublishedOption[]> {
  if (!process.env.DATABASE_URL?.trim()) return [];
  try {
    const rows = await prisma.lmsCourse.findMany({
      where: { ...lmsPublishedCourseWhere, slug: { in: courseSlugs } },
      select: { slug: true, title: true, category: true },
      take: courseSlugs.length,
    });
    return rows.filter(hasPublicCoursePage).map(({ slug, title }) => ({ slug, title }));
  } catch {
    // Never replace a failed live catalogue read with seed data.
    return [];
  }
}

export default async function PathwayPage() {
  return (
    <div className={PUBLIC_SHELL_INNER_CLASS}>
      <header
        data-pv-hero
        className="grid gap-6 py-8 md:grid-cols-[1fr_32%] md:items-center md:gap-12 md:py-12"
      >
        <div>
          <p className={LANDING_EYEBROW_CLASS}>Restoration training planner</p>
          <h1 className="mt-3 max-w-2xl font-[family-name:var(--font-display)] text-4xl leading-tight font-semibold tracking-tight text-slate-950 md:text-5xl">
            What should I learn next?
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-700">
            Choose your role and confidence level for a practical exercise and a starting point for
            your training.
          </p>
          <a
            href="#budget"
            className="mt-4 inline-block font-semibold text-[#095c9d] underline underline-offset-4"
          >
            Skip to the training budget
          </a>
        </div>
        <Image
          src="/images/hero-tiles/water-moisture-check.webp"
          alt="Checking moisture on a restoration job"
          width={540}
          height={340}
          sizes="(min-width: 768px) 32vw, 92vw"
          className="h-36 w-full rounded-2xl object-cover md:h-56"
        />
      </header>
      <div data-pv-motion className="motion-safe:animate-fade-in">
        <PathwayPlanner courses={await publishedOptions()} enabled={subscriptionsEnabled()} />
      </div>
    </div>
  );
}
