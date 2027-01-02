import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import type { Metadata } from 'next';
import Link from 'next/link';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { DISPLAY_XL } from '@/components/marketing/buttons';
import { RESOURCES_HEADING_ID, ResourcesBrowser } from '@/components/resources/ResourcesBrowser';
import { ItemListSchema } from '@/components/seo/JsonLd';
import { EVIDENCE_ARTICLE_PATH, EVIDENCE_CHECKLIST_PATH } from '@/lib/resources/evidence-checklist';
import { FREE_RESOURCES } from '@/lib/resources/free-resources';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const pageUrl = 'https://carsi.com.au/resources';

export const metadata: Metadata = {
  title: 'Free Restoration Guides: Moisture, Mould, Flood and Building Codes',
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

const MORE_FROM_CARSI = [
  {
    title: 'The record nobody calls a report',
    body: 'The article behind the checklist: what to write down on a job, and why.',
    href: EVIDENCE_ARTICLE_PATH,
  },
  {
    title: 'Training guides by role',
    body: 'For builders, insurers, facility teams, healthcare, strata and cleaning contractors.',
    href: '/role-guides',
  },
];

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

      <section className="bg-[#071426] text-white">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-14 pb-16 md:pt-20 md:pb-24`}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
            <h1
              id={RESOURCES_HEADING_ID}
              tabIndex={-1}
              className="font-[family-name:var(--font-display)] text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance focus:outline-none md:text-[4.5rem]"
            >
              Free guides for restoration and cleaning professionals
            </h1>
            <p className="text-base leading-relaxed text-pretty text-[#c6d5e6] md:text-lg">
              Handbooks, fact sheets and codes from Australian and New Zealand government bodies,
              gathered in one place. Each one is openly licensed and links straight to the
              publisher. Use the filters to narrow the list by topic or by state.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:mt-16 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-5">
            <Link
              href={EVIDENCE_CHECKLIST_PATH}
              className="group relative flex min-h-[20rem] items-end overflow-hidden rounded-[2rem] focus-visible:ring-4 focus-visible:ring-[#ffb224] focus-visible:outline-none md:min-h-[26rem]"
            >
              <Image
                src="/images/courses/risk-assessment.webp"
                alt=""
                fill
                priority
                sizes="(min-width: 1024px) 52vw, 94vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
                style={{ objectPosition: '50% 40%' }}
              />
              <span className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/55 to-transparent" />
              <span className="relative flex w-full items-end justify-between gap-6 p-7 md:p-10">
                <span>
                  <span className="text-sm font-semibold text-[#ffcf70]">From CARSI</span>
                  <span className="mt-2 block max-w-lg font-[family-name:var(--font-display)] text-3xl leading-[1.08] font-semibold tracking-[-0.02em] text-balance md:text-[2.75rem]">
                    A free one-page evidence checklist for restoration jobs
                  </span>
                </span>
                <ArrowUpRight
                  className="h-8 w-8 shrink-0 transition group-hover:text-[#ffb224]"
                  aria-hidden
                />
              </span>
            </Link>
            <div className="grid gap-4 lg:gap-5">
              {MORE_FROM_CARSI.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex flex-col justify-between gap-8 rounded-[2rem] bg-[#12263f] p-7 transition-colors hover:bg-[#1a3557] focus-visible:ring-4 focus-visible:ring-[#ffb224] focus-visible:outline-none md:p-8"
                >
                  <ArrowUpRight
                    className="h-7 w-7 self-end transition group-hover:text-[#ffb224]"
                    aria-hidden
                  />
                  <span>
                    <span className="block font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] text-balance">
                      {item.title}
                    </span>
                    <span className="mt-2 block text-[15px] leading-relaxed text-[#c6d5e6]">
                      {item.body}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="bg-white py-16 md:py-28">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <ResourcesBrowser />
        </div>
      </div>

      <section aria-labelledby="how-we-choose-heading" className="bg-[#f1f5fa] py-20 md:py-28">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <h2 id="how-we-choose-heading" className={`max-w-[14ch] text-slate-950 ${DISPLAY_XL}`}>
            How we choose free resources
          </h2>
          <dl className="mt-12 grid gap-x-16 gap-y-10 md:mt-16 md:grid-cols-2">
            {SELECTION_NOTES.map((note) => (
              <div key={note.heading} className="border-t border-slate-300 pt-5">
                <dt className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em] text-slate-950">
                  {note.heading}
                </dt>
                <dd className="mt-3 text-[15px] leading-relaxed text-slate-700">{note.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <HomeFinalCtaSection
        title="Read the guide, then train for the job"
        body="The guides explain the building. CARSI courses teach the work, online and around your roster."
        scene="cec-courses"
        primary={{ label: 'Browse the catalogue', href: '/courses' }}
        secondary={{ label: 'Find my pathway', href: '/pathways' }}
      />
    </>
  );
}
