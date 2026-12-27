import { notFound } from 'next/navigation';
import Link from 'next/link';

import { DesignationCard } from '@/components/designations/DesignationCard';
import { PublicConversionJourneyBand } from '@/components/marketing/public-premium/PublicConversionJourneyBand';
import { PublicMarketingHero } from '@/components/marketing/public-premium/PublicMarketingHero';
import { PublicPremiumSection } from '@/components/marketing/public-premium/PublicPremiumSection';
import { getDesignationRegistry } from '@/lib/designations/registry';
import { listDesignationSummaries } from '@/lib/server/designations';
import { designationsEnabled } from '@/lib/server/designations-flag';

export const revalidate = 300;

export const metadata = {
  title: 'CARSI Designations — Southern Hemisphere Restoration Credentials',
  description:
    'CARSI Southern Hemisphere Restoration Designations complement the IICRC — Australian-produced credentials for training the IICRC does not offer. Not an IICRC certification.',
};

export default function DesignationsIndexPage() {
  if (!designationsEnabled()) notFound();

  const registry = getDesignationRegistry();
  const summaries = listDesignationSummaries();

  return (
    <>
      <PublicMarketingHero
        theme="indigo"
        eyebrow="CARSI credentials"
        title={registry.program}
        lead={registry.programSummary}
        actions={
          <>
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
            >
              Courses that earn designations
            </Link>
            <Link
              href="/about"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800"
            >
              About CARSI
            </Link>
          </>
        }
        aside={
          registry.positioning ? (
            <p className="rounded-[1.35rem] border border-[#2490ed]/25 bg-gradient-to-br from-sky-50/90 to-white p-6 text-sm font-medium leading-relaxed text-[#0f5fa8] shadow-[0_20px_50px_-28px_rgba(36,144,237,0.25)]">
              {registry.positioning}
            </p>
          ) : undefined
        }
      />

      <PublicPremiumSection
        eyebrow="Credential map"
        title="Southern Hemisphere Restoration Designations"
        lead="Each designation links to its requirements and the courses that count toward it. These are CARSI-issued credentials — not IICRC certification."
        className="border-t border-slate-200/70 bg-[#fafbfc] py-16 md:py-24"
      >
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {summaries.map((s) => (
            <DesignationCard
              key={s.definition.slug}
              designation={s.definition}
              totalSteps={s.totalSteps}
            />
          ))}
        </div>
      </PublicPremiumSection>

      <PublicConversionJourneyBand subline="Open a course to see designation eligibility, CEC approval where stated, and enrolment options." />
    </>
  );
}