import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { StaticMarketingClosingCta } from '@/components/marketing/StaticMarketingClosingCta';
import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { HeroScene } from '@/components/marketing/scene/PageScene';
import {
  FROM_IICRC_APPROVED_CEC_PROVIDER,
  IICRC_APPROVED_CEC_PROVIDER,
} from '@/lib/iicrc/approved-wording';
import { industryHubCards } from '@/lib/marketing/industry-hub';
import { getIndustryScene } from '@/lib/marketing/page-scenes';

export const metadata: Metadata = {
  title: 'Industry Training Solutions',
  description: `Restoration training for ${industryHubCards.length} industries across Australia, ${FROM_IICRC_APPROVED_CEC_PROVIDER}. Sector-specific restoration courses with verifiable credentials for healthcare, hospitality, mining, plumbing, NDIS, real estate, and more.`,
  alternates: { canonical: '/industries' },
};

export default function IndustriesPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white">
        <div className={`relative ${PUBLIC_SHELL_INNER_CLASS} py-16 md:py-24`}>
          <p className={LANDING_EYEBROW_CLASS}>Industry Solutions</p>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950 md:text-[3.1rem] md:leading-[1.06]">
            Industry Training Solutions
          </h1>
          <p className={`mt-5 max-w-2xl text-pretty ${LANDING_LEAD_CLASS}`}>
            Restoration training for {industryHubCards.length} industries across Australia, from an{' '}
            {IICRC_APPROVED_CEC_PROVIDER}. Each pathway uses CARSI course areas, verifiable
            credentials, and CEC hours only where the IICRC has approved the course.
          </p>
        </div>
        <HeroScene scene="industry:facility-management" />
      </section>

      <section aria-label="Industries" className="bg-[#fafbfc] py-16 md:py-24">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-6 sm:grid-cols-2 lg:grid-cols-3`}>
          {industryHubCards.map((industry) => {
            const scene = getIndustryScene(industry.slug);
            return (
              <Link
                key={industry.slug}
                href={`/industries/${industry.slug}`}
                className="group overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-[#2490ed]/35 hover:shadow-[0_28px_60px_-32px_rgba(15,23,42,0.4)] focus-visible:ring-2 focus-visible:ring-[#2490ed]/45 focus-visible:outline-none"
              >
                {scene ? (
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-200">
                    <Image
                      src={scene.src}
                      alt={scene.alt}
                      fill
                      sizes="(min-width: 1024px) 28vw, (min-width: 640px) 46vw, 94vw"
                      className="object-cover transition duration-700 ease-out motion-safe:group-hover:scale-105"
                    />
                  </div>
                ) : null}
                <div className="p-6">
                  <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-semibold text-slate-950">
                    <industry.Icon className="h-5 w-5 shrink-0 text-[#146fc2]" aria-hidden />
                    {industry.label}
                    <ArrowRight
                      className="ml-auto h-4 w-4 shrink-0 text-[#146fc2] transition group-hover:translate-x-1"
                      aria-hidden
                    />
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {industry.description}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {industry.areas.map((area) => (
                      <span
                        key={area}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-16 md:py-20">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} text-center`}>
          <h2 className={LANDING_DISPLAY_H2_CLASS}>Not sure which pathway?</h2>
          <p className={`mx-auto mt-4 max-w-xl ${LANDING_LEAD_CLASS}`}>
            Browse all courses by CARSI course area or contact us for guidance.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white transition hover:bg-[#0f5fa8]"
            >
              Browse All Courses
            </Link>
            <Link
              href="/pathways"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800 transition hover:border-[#2490ed]/40 hover:text-[#146fc2]"
            >
              View Pathways
            </Link>
          </div>
        </div>
      </section>

      <StaticMarketingClosingCta />
    </>
  );
}
