import type { Metadata } from 'next';
import Link from 'next/link';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoCards } from '@/components/marketing/page/PagePhoto';
import { sceneForHref } from '@/lib/marketing/page-scenes';
import { PageSection } from '@/components/marketing/page/PageSection';
import {
  FROM_IICRC_APPROVED_CEC_PROVIDER,
  IICRC_APPROVED_CEC_PROVIDER,
} from '@/lib/iicrc/approved-wording';
import { industryHubCards } from '@/lib/marketing/industry-hub';

export const metadata: Metadata = {
  title: 'Industry Training Solutions',
  description: `Restoration training for ${industryHubCards.length} industries across Australia, ${FROM_IICRC_APPROVED_CEC_PROVIDER}. Sector-specific restoration courses with verifiable credentials for healthcare, hospitality, mining, plumbing, NDIS, real estate, and more.`,
  alternates: { canonical: '/industries' },
};

export default function IndustriesPage() {
  return (
    <>
      <PageHero
        scene="tower-glass"
        inset="clinic"
        title="Industry Training Solutions"
        lead={
          <p>
            Restoration training for {industryHubCards.length} industries across Australia, from an{' '}
            {IICRC_APPROVED_CEC_PROVIDER}. Each pathway uses CARSI course areas, verifiable
            credentials, and CEC hours only where the IICRC has approved the course.
          </p>
        }
        actions={
          <>
            <Link href="/courses" className={BUTTON_WHITE}>
              Browse all courses
            </Link>
            <Link href="/pathways" className={BUTTON_ON_DARK}>
              View pathways
            </Link>
          </>
        }
      />
      <PageSection
        tone="soft"
        title="Find your site"
        lead="Open your industry to see the problems crews meet there and the courses that cover them."
      >
        <PhotoCards
          items={industryHubCards.map((industry) => ({
            href: `/industries/${industry.slug}`,
            title: industry.label,
            body: industry.description,
            photo: sceneForHref(`/industries/${industry.slug}`),
          }))}
        />
      </PageSection>
      <HomeFinalCtaSection
        scene="crew-plan"
        title="Not sure where your crew fits?"
        body="Tell us the sites you work and CARSI will point you to the right courses."
        primary={{ label: 'Talk to CARSI', href: '/contact' }}
        secondary={{ label: 'Browse the catalogue', href: '/courses' }}
      />
    </>
  );
}
