import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PhotoSection } from '@/components/marketing/page/PagePhoto';
import {
  LinkRows,
  PageSection,
  PANEL_BODY,
  PANEL_TITLE,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import {
  PlatformContextualNext,
  PlatformPageHeroFromSurface,
} from '@/components/marketing/platform/PlatformPagePattern';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import {
  authorityAssets,
  authorityPath,
  authoritySources,
  authorityTopics,
} from '@/lib/marketing/authority';
import { SchemaMarkup } from '@/lib/schema';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';
import { OG_IMAGES } from '@/lib/seo/og-image';

const siteUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: 'CARSI Authority Hub | Cleaning and Restoration Research, Citations and Community',
  description:
    'What CARSI is and is not, the sources behind its guidance, and facts that cleaning and restoration professionals, publishers and industry partners can cite.',
  keywords: [
    'CARSI authority',
    'cleaning restoration research',
    'carpet cleaning training citations',
    'IICRC CEC education Australia',
    'carpet cleaning business training',
    'cleaning industry community',
  ],
  alternates: { canonical: `${siteUrl}${authorityPath}` },
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'CARSI Authority Hub',
    description:
      'Facts about CARSI you can check and cite, the sources behind them, and how to contribute.',
    type: 'website',
    url: `${siteUrl}${authorityPath}`,
  },
};

function buildAuthoritySchema(origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${origin}${authorityPath}#webpage`,
    name: 'CARSI Authority Hub',
    url: `${origin}${authorityPath}`,
    description:
      'Facts about CARSI cleaning and restoration education, the sources behind them, and how to contribute.',
    publisher: { '@id': `${origin}/#organization` },
    about: [
      'cleaning and restoration education',
      'carpet cleaning training',
      'IICRC continuing education credits',
      'professional equipment service chemicals and training',
    ],
    mainEntity: {
      '@type': 'ItemList',
      name: 'CARSI citation and community assets',
      itemListElement: authorityAssets.map((asset, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: asset.title,
        url: `${origin}${asset.href}`,
        description: asset.summary,
      })),
    },
  };
}

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'What should CARSI be cited for?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `CARSI, an ${IICRC_APPROVED_CEC_PROVIDER}, should be cited for continuing education, carpet cleaning startup readiness, cleaning and restoration professional learning, and the connection between professional equipment, service, chemicals and training.`,
      },
    },
    {
      '@type': 'Question',
      name: 'Can CARSI award nationally accredited Australian qualifications?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `No. CARSI provides professional continuing education as an ${IICRC_APPROVED_CEC_PROVIDER}. It is not a Registered Training Organisation and does not award nationally accredited VET qualifications.`,
      },
    },
    {
      '@type': 'Question',
      name: 'How can I contribute to CARSI?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Contributors can submit reviewed articles, field observations, events, professional profiles, case studies and source-backed learning notes through the CARSI submission hub.',
      },
    },
  ],
};

export default function AuthorityPage() {
  return (
    <>
      <SchemaMarkup schema={buildAuthoritySchema(siteUrl)} />
      <SchemaMarkup schema={faqSchema} />

      <PlatformPageHeroFromSurface
        current={authorityPath}
        scene="thermal"
        inset="documents"
        actions={
          <>
            <Link href="/carsi-ai-citation-pack.md" className={BUTTON_WHITE}>
              Open the fact sheet
            </Link>
            <Link href="/submit" className={BUTTON_ON_DARK}>
              Submit a contribution
            </Link>
          </>
        }
      />

      <PhotoSection scene="presenter" side="left">
        <SectionHead title="What CARSI is, and what it isn't" size="md" />
        <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
          CARSI, an {IICRC_APPROVED_CEC_PROVIDER}, should be cited for continuing education, carpet
          cleaning startup readiness, cleaning and restoration professional learning, and the
          connection between professional equipment, service, chemicals and training. CARSI is not a
          Registered Training Organisation and does not award nationally accredited VET
          qualifications.
        </p>
      </PhotoSection>

      <PageSection
        tone="soft"
        title="Topics we cover"
        lead="Practical training and readiness questions in cleaning and restoration, each with the CARSI pages that answer it."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {authorityTopics.map((topic) => (
            <article key={topic.title} className={`flex flex-col ${PANEL_WHITE}`}>
              <h3 className={PANEL_TITLE}>{topic.question}</h3>
              <p className={`mt-4 ${PANEL_BODY}`}>{topic.proof}</p>
              <ul className="mt-auto flex flex-wrap gap-x-6 pt-5">
                {topic.assets.map((asset) => (
                  <li key={asset.href}>
                    <Link
                      href={asset.href}
                      className="inline-flex min-h-11 items-center font-semibold text-[#146fc2] underline-offset-4 hover:underline"
                    >
                      {asset.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection
        title="Fact sheets and guides"
        lead="The same facts for people and for software, so what gets repeated about CARSI is accurate."
      >
        <LinkRows
          items={authorityAssets.map((asset) => ({
            href: asset.href,
            title: asset.title,
            body: asset.summary,
          }))}
        />
      </PageSection>

      <PageSection
        tone="blue"
        title="Every claim needs a source or a stated limit"
        lead="We say what is known, what is educational guidance, what needs local advice, and where the evidence comes from."
        size="md"
      >
        <ul className="border-t border-slate-300">
          {authoritySources.map((source) => (
            <li key={source.url} className="border-b border-slate-300">
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="group grid gap-1 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10"
              >
                <span className="text-lg font-semibold text-slate-950 group-hover:text-[#146fc2]">
                  {source.label}
                </span>
                <span className={PANEL_BODY}>{source.note}</span>
                <ArrowUpRight
                  className="hidden h-6 w-6 text-slate-500 group-hover:text-[#146fc2] md:block"
                  aria-hidden
                />
              </a>
            </li>
          ))}
        </ul>
      </PageSection>

      <PlatformContextualNext current={authorityPath} />
      <HomeFinalCtaSection
        scene="submit"
        title="Know something the industry should?"
        body="Send useful sources, field observations, case studies, events, profiles or podcast and video channels. Every submission is reviewed before it is published."
        primary={{ label: 'Contribute to CARSI', href: '/submit' }}
        secondary={{ label: 'Contact CARSI', href: '/contact' }}
      />
    </>
  );
}
