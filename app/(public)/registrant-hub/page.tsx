import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, BookOpen, Building2, CalendarDays, ExternalLink, Users } from 'lucide-react';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import {
  PlatformContextualNext,
  PlatformMidCtaBanner,
  PlatformPageHeroFromSurface,
  PlatformPageSection,
} from '@/components/marketing/platform/PlatformPagePattern';
import { CecRenewalPlanner } from '@/components/marketing/registrant-hub/CecRenewalPlanner';
import { BreadcrumbSchema, CitablePassage, FAQSchema, WebPageSchema } from '@/components/seo';
import { APPROVED_FOR_IICRC_CECS, IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import {
  CHECKED_ON,
  IICRC_SOURCES,
  INDEPENDENCE_NOTE,
  REGISTRANT_HUB_FAQS,
  REGISTRANT_HUB_PATH,
  RENEWAL_STEPS,
  RENEWAL_STEP_SOURCES,
  hubStandardRows,
} from '@/lib/marketing/registrant-hub';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';
import { OG_IMAGES } from '@/lib/seo/og-image';

/**
 * `/registrant-hub` — free tools and plain answers for IICRC registrants, firms, education
 * providers and anyone checking who to hire, in Australia and New Zealand.
 * Every fact is held in `src/lib/marketing/registrant-hub.ts` with its source and the date it
 * was checked; read that file's header before changing any copy here.
 */

const PAGE_URL = `https://carsi.com.au${REGISTRANT_HUB_PATH}`;
const TITLE = 'IICRC CEC Renewal Planner & Registrant Hub (AU & NZ)';
const DESCRIPTION =
  'Free for IICRC registrants in Australia and New Zealand: work out how many CECs you still need and when your cycle ends, see current IICRC standard editions and the Australian AS-IICRC S500:2025, find courses, and check Certified Firms.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    'IICRC CEC renewal Australia',
    'IICRC CEC renewal requirements',
    'how many CECs IICRC',
    'IICRC renewal New Zealand',
    'AS-IICRC S500:2025',
    'IICRC standards current edition',
    'IICRC Certified Firms Australia',
    'IICRC continuing education credits Australia',
  ],
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: `${TITLE} | CARSI`,
    description: DESCRIPTION,
    type: 'website',
    url: PAGE_URL,
  },
  alternates: { canonical: PAGE_URL },
};

const COURSES_APPROVED_LABEL = `Courses ${APPROVED_FOR_IICRC_CECS}`;

const AUDIENCE_CARDS = [
  {
    Icon: Users,
    who: 'Registrants',
    what: 'Plan your CEC hours and renewal date in under a minute.',
    href: '#cec-planner',
    cta: 'Open the planner',
  },
  {
    Icon: Building2,
    who: 'Firm owners',
    what: 'A Certified Firm can renew only when its Certified Technicians are current. Keep your team on track.',
    href: '/pricing',
    cta: 'Team and membership options',
  },
  {
    Icon: CalendarDays,
    who: 'Education providers',
    what: 'List your course or event free on the national industry calendar.',
    href: '/submit/event',
    cta: 'Submit an event',
  },
  {
    Icon: BookOpen,
    who: 'Standards',
    what: 'Current editions, including the Australian adoption of S500.',
    href: '#standards',
    cta: 'See editions',
  },
  {
    Icon: BadgeCheck,
    who: 'Hiring a restorer',
    what: "Check a company on the IICRC's own register before you sign.",
    href: '#verify',
    cta: 'How to check',
  },
] as const;

export default function RegistrantHubPage() {
  const standards = hubStandardRows();

  return (
    <>
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: 'https://carsi.com.au' },
          { name: 'Registrant Hub', url: PAGE_URL },
        ]}
      />
      <WebPageSchema name={TITLE} description={DESCRIPTION} url={PAGE_URL} />
      <FAQSchema questions={REGISTRANT_HUB_FAQS} />

      <PlatformPageHeroFromSurface
        current={REGISTRANT_HUB_PATH}
        scene="renewal"
        variant="editorial"
        actions={
          <>
            <Link
              href="#cec-planner"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
            >
              Plan my CEC renewal
            </Link>
            <Link
              href="/iicrc-cec-courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800 hover:border-[#2490ed]/40 hover:text-[#146fc2]"
            >
              {COURSES_APPROVED_LABEL}
            </Link>
          </>
        }
      />

      <PlatformPageSection
        id="hub-who"
        eyebrow="One hub, five doors"
        title="Start where you stand"
        lead={`Run by CARSI, an ${IICRC_APPROVED_CEC_PROVIDER}, for the whole industry across Australia and New Zealand — not only CARSI students. Free to use.`}
      >
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {AUDIENCE_CARDS.map(({ Icon, who, what, href, cta }) => (
            <li
              key={who}
              className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <Icon className="h-6 w-6 text-[#146fc2]" aria-hidden />
              <h3 className="mt-3 font-semibold text-slate-950">{who}</h3>
              <p className="mt-2 flex-1 text-sm text-slate-600">{what}</p>
              <Link
                href={href}
                className="mt-4 text-sm font-semibold text-[#146fc2] hover:underline"
              >
                {cta} →
              </Link>
            </li>
          ))}
        </ul>
      </PlatformPageSection>

      <section
        id="cec-planner"
        aria-labelledby="cec-planner-heading"
        className="scroll-mt-24 border-t border-slate-200/70 bg-[#fafbfc] py-16 md:py-24"
      >
        <div className="relative w-full px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-16">
          <h2
            id="cec-planner-heading"
            className="font-[family-name:var(--font-display)] text-[1.9rem] leading-tight font-semibold tracking-[-0.02em] text-slate-950 md:text-[2.4rem]"
          >
            CEC renewal planner
          </h2>
          <CitablePassage
            variant="key-takeaway"
            className="mt-4 max-w-3xl text-base text-slate-700 md:text-lg"
          >
            The IICRC says Certified Technicians need 14 CECs every four years, and Master and
            Inspector certifications need 14 CECs every two years. Each CEC hour is one hour of
            approved education.
          </CitablePassage>
          <p className="mt-2 text-sm text-slate-500">
            Read on iicrc.org on {CHECKED_ON}.{' '}
            <a
              href={IICRC_SOURCES.technicianFaq}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Technician rule
            </a>{' '}
            ·{' '}
            <a
              href={IICRC_SOURCES.generalFaq}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Master and Inspector rule
            </a>
          </p>
          <div className="mt-8">
            <CecRenewalPlanner />
          </div>

          <h3 className="mt-12 text-lg font-semibold text-slate-950">
            How renewal works, step by step
          </h3>
          <ol className="mt-4 max-w-3xl list-decimal space-y-2 pl-5 text-slate-700">
            {RENEWAL_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-slate-500">
            Steps from the{' '}
            <a
              href={RENEWAL_STEP_SOURCES.technician}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              IICRC Australian FAQ
            </a>
            ; the step for Certified Firms is from the{' '}
            <a
              href={RENEWAL_STEP_SOURCES.firmRenewal}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              IICRC FAQ
            </a>
            .
          </p>
        </div>
      </section>

      <PlatformPageSection
        id="standards"
        eyebrow="IICRC standards"
        title="Current editions, at a glance"
        lead="Names, editions and publication dates only. CARSI does not reproduce standard text; buy the standard from its publisher."
        tone="white"
      >
        <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200/80">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="sr-only">
              Current IICRC standard editions and the Australian adoption of S500
            </caption>
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Standard
                </th>
                <th scope="col" className="px-4 py-3">
                  Title
                </th>
                <th scope="col" className="px-4 py-3">
                  Edition
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {standards.map((row) => (
                <tr key={row.name}>
                  <th
                    scope="row"
                    className="px-4 py-3 font-semibold whitespace-nowrap text-slate-950"
                  >
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[#146fc2]"
                    >
                      {row.name}
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </th>
                  <td className="px-4 py-3 text-slate-700">{row.title}</td>
                  <td className="px-4 py-3 text-slate-700">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-3xl text-sm text-slate-600">
          The IICRC invites anyone affected by its standards to take part in public reviews. Status
          updates and review notices are on the{' '}
          <a
            href={IICRC_SOURCES.standards}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            IICRC standards page
          </a>{' '}
          — Australian and New Zealand voices count.
        </p>
      </PlatformPageSection>

      <PlatformMidCtaBanner
        title="Short on CEC hours?"
        lead="Self-paced online courses, written for Australian and New Zealand jobs. Each one the IICRC has approved shows its CEC hours and approval expiry."
        primaryHref="/iicrc-cec-courses"
        primaryLabel={COURSES_APPROVED_LABEL}
        secondaryHref="/calendar"
        secondaryLabel="Industry calendar"
      />

      <PlatformPageSection
        id="verify"
        eyebrow="Before you hire"
        title="How to check a restorer against the IICRC’s own register"
        layout="split"
      >
        <ol className="list-decimal space-y-3 pl-5 text-slate-700">
          <li>
            Search the company on the{' '}
            <a
              href={IICRC_SOURCES.globalLocator}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#146fc2] underline"
            >
              IICRC Global Locator
            </a>
            , the IICRC&apos;s own register of Certified Firms and technicians. The same page links
            to companies found using the IICRC logo without being Certified Firms.
          </li>
          <li>
            Read{' '}
            <a
              href={IICRC_SOURCES.certifiedFirm}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#146fc2] underline"
            >
              how Certified Firms work
            </a>{' '}
            on iicrc.org.
          </li>
          <li>
            Checking a CARSI certificate? Every CARSI credential carries its own verification link
            and ID; open that link to confirm it was issued by CARSI.
          </li>
        </ol>
      </PlatformPageSection>

      <HomeFaqSection
        faqs={REGISTRANT_HUB_FAQS}
        title="Registrant questions, answered"
        lead="Plain answers, each tied to the IICRC page it comes from."
      />

      <section className="border-t border-slate-200/70 bg-white py-8">
        <p className="w-full px-4 text-xs text-slate-500 sm:px-6 lg:px-8 xl:px-12 2xl:px-16">
          {INDEPENDENCE_NOTE}
        </p>
      </section>

      <PlatformContextualNext current={REGISTRANT_HUB_PATH} />
    </>
  );
}
