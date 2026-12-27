import type { Metadata } from 'next';
import Link from 'next/link';

import { LANDING_LEAD_CLASS } from '@/components/landing/public-shell-width';
import { PublicConversionJourneyBand } from '@/components/marketing/public-premium/PublicConversionJourneyBand';
import { PublicMarketingHero } from '@/components/marketing/public-premium/PublicMarketingHero';
import { PublicPremiumSection } from '@/components/marketing/public-premium/PublicPremiumSection';
import { RESOURCES_HEADING_ID, ResourcesBrowser } from '@/components/resources/ResourcesBrowser';
import { ItemListSchema } from '@/components/seo/JsonLd';
import { FREE_RESOURCES } from '@/lib/resources/free-resources';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const pageUrl = 'https://carsi.com.au/resources';

export const metadata: Metadata = {
  title: 'Free Resources for Restoration and Cleaning Professionals',
  description:
    'Free guides, handbooks and fact sheets from Australian and New Zealand government bodies on moisture, ventilation, timber floors, flooding and mould. Open licences only, linked to the official source.',
  alternates: { canonical: pageUrl },
  openGraph: {
    title: 'Free Resources for Restoration and Cleaning Professionals | CARSI',
    description:
      'Open-licence government guides on moisture, ventilation, timber, flood recovery and mould, linked to the official publisher.',
    url: pageUrl,
    siteName: 'CARSI',
    ...OG_LOCALE_FIELDS,
    type: 'website',
  },
};

const SELECTION_NOTES = [
  {
    heading: 'Open licences only',
    body: 'We list a publication only when it carries a Creative Commons Attribution licence, a CC0 dedication, or is legislation with no copyright. Anything with non-commercial, no-derivatives or unclear terms is left out.',
  },
  {
    heading: 'Linked to the official source',
    body: 'Every card goes to the publisher’s own site. CARSI does not copy or host the files. Some links are to a particular edition, so check the publisher’s site for later versions and amendments.',
  },
  {
    heading: 'Checked on the read date',
    body: 'Each card shows the day we last checked the item and its licence. Publishers update and withdraw documents, so confirm the current version on their site before you rely on it.',
  },
  {
    heading: 'No affiliation',
    body: 'CARSI is not affiliated with, endorsed by or partnered with any publisher listed here. Licences cover the publisher’s own text only, and logos, trade marks, photographs and third-party material are excluded. These resources are general information, not legal or engineering advice.',
  },
] as const;

export default function FreeResourcesPage() {
  return (
    <>
      <ItemListSchema
        name="CARSI Free Resources"
        description="Open-licence Australian and New Zealand government guides for restoration and cleaning professionals, linked to the official source."
        items={FREE_RESOURCES.map((item) => ({
          name: item.title,
          url: item.url,
          description: item.note,
        }))}
      />

      <PublicMarketingHero
        theme="emerald"
        eyebrow="Free resources"
        title="Government guides for restoration and cleaning professionals"
        lead="Handbooks, fact sheets and codes from Australian and New Zealand government bodies, gathered in one place. Each one is openly licensed and links straight to the publisher. Filter by topic or state — no account required."
        titleId={RESOURCES_HEADING_ID}
        actions={
          <>
            <a
              href="#resources-browser"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
            >
              Browse the library
            </a>
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800"
            >
              CARSI courses
            </Link>
          </>
        }
      />

      <PublicPremiumSection
        className="border-t border-slate-200/70 bg-[#fafbfc] py-12 md:py-16"
        eyebrow="Library"
        title="Filter by topic or jurisdiction"
        lead="Every entry links to the publisher. We do not host copies on CARSI."
      >
        <div id="resources-browser" className="mt-8 scroll-mt-28">
          <ResourcesBrowser />
        </div>
      </PublicPremiumSection>

      <PublicPremiumSection
        className="border-t border-slate-200/70 bg-white py-14 md:py-20"
        eyebrow="Editorial standard"
        title="How we choose free resources"
      >
        <dl className="mt-8 grid gap-6 md:grid-cols-2">
          {SELECTION_NOTES.map((note) => (
            <div
              key={note.heading}
              className="rounded-2xl border border-slate-200/80 bg-[#fafbfc] p-6"
            >
              <dt className="text-base font-semibold text-slate-950">{note.heading}</dt>
              <dd className={`mt-2 ${LANDING_LEAD_CLASS}`}>{note.body}</dd>
            </div>
          ))}
        </dl>
      </PublicPremiumSection>

      <PublicConversionJourneyBand
        headline="Ready to go deeper?"
        subline="Free resources complement CARSI courses — explore the catalogue or find a learning pathway that matches your role."
      />
    </>
  );
}