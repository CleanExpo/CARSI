import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_PREMIUM_CONTENT_CLASS,
} from '@/components/landing/public-shell-width';
import { PublicConversionJourneyBand } from '@/components/marketing/public-premium/PublicConversionJourneyBand';
import { PublicMarketingHero } from '@/components/marketing/public-premium/PublicMarketingHero';
import { PricingTiers } from '@/components/pricing/PricingTiers';
import { FREE_OFFER } from '@/lib/pricing/free-offer';

type FaqItem = { question: string; answer: string };

export function PublicPricingPageContent({
  live,
  teamsLive,
  perCourseLabel,
  faqItems,
  freeOfferCard,
}: {
  live: boolean;
  teamsLive: boolean;
  perCourseLabel: string;
  faqItems: FaqItem[];
  freeOfferCard: ReactNode;
}) {
  const heroLead = teamsLive
    ? 'Buy any course individually, unlock every published class with yearly membership, or seat your crew on Teams plans — prices in AUD, GST included.'
    : live
      ? 'Buy any course individually or unlock every published class with yearly membership. Team seats are sold per course until Teams billing is live.'
      : 'Buy any course individually today. Free courses and resources need no card. Yearly membership is listed when checkout is open.';

  return (
  <>
      <PublicMarketingHero
        theme="amber"
        eyebrow="Training & pricing"
        title="Clear access to professional restoration training"
        lead={heroLead}
        actions={
          <>
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white shadow-[0_14px_40px_-16px_rgba(20,111,194,0.55)] transition hover:bg-[#0f5fa8]"
            >
              Explore courses
            </Link>
            <Link
              href="/pathways"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800 hover:border-[#2490ed]/40"
            >
              Pathway advisor
            </Link>
          </>
        }
        aside={
          <div className="rounded-[1.35rem] border border-[#f2cf8f]/70 bg-[#fff8ed] p-6 text-sm leading-relaxed text-[#7a3500] shadow-[0_24px_60px_-32px_rgba(122,53,0,0.25)]">
            CARSI courses carry CARSI Southern Hemisphere Restoration Designations. CARSI does not
            deliver IICRC certification — that comes through schools and examinations approved by
            the IICRC.
            <p className="mt-4 text-xs text-[#9a4a00]/90">
              Per-course from {perCourseLabel}. Managed via Stripe.
            </p>
          </div>
        }
      />

      <section className="border-t border-slate-200/70 bg-[#f6f8fb] py-12 md:py-16">
        <div className={`${PUBLIC_PREMIUM_CONTENT_CLASS} grid gap-5 lg:grid-cols-2`}>
          <article className="rounded-2xl border border-[#f2cf8f]/80 bg-[#fff8ed] p-6 shadow-sm md:p-8">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#7a3500] uppercase">
              Plan your learning
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-950">
              Buying more than one course? Start with a pathway.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              See which courses suit CEC maintenance, multi-discipline refreshers, or staged beginner
              to advanced study.{' '}
              <Link
                href="/restoration-training-cost-australia"
                className="font-medium text-[#7a3500] underline underline-offset-2"
              >
                Training costs in Australia
              </Link>{' '}
              explains certification versus continuing education.
            </p>
            <Link
              href="/pathways"
              className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#9a4a00] px-6 text-sm font-semibold text-white hover:bg-[#7a3500]"
            >
              Find my pathway
            </Link>
          </article>
          <article className="rounded-2xl border border-[#b8dbfb] bg-gradient-to-br from-white to-sky-50/80 p-6 shadow-sm md:p-8">
            <p className={LANDING_EYEBROW_CLASS}>Facility & hotel crews</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-950">
              Training more than one technician?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {teamsLive
                ? 'Teams plans are listed below. The facility-management industry page maps seats to live pathways and employer proof-packs.'
                : 'Buy team seats on any course card. The facility-management page maps courses to pathways and proof-packs for employers.'}
            </p>
            <Link
              href="/industries/facility-management"
              className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#146fc2] px-6 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
            >
              Facility management path
            </Link>
          </article>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-14 md:py-20" aria-label="Plans">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Plans</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Choose how you access CARSI</h2>
          <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>
            Per-course enrolment, yearly membership when available, and team seats — same catalogue,
            different buying motion.
          </p>
          <div className="mt-10">
            <PricingTiers
              subscriptionsEnabled={live}
              teamsEnabled={teamsLive}
              perCoursePriceLabel={perCourseLabel}
            />
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-[#fafbfc] py-14 md:py-20" aria-label={FREE_OFFER.title}>
        <div className={`${PUBLIC_PREMIUM_CONTENT_CLASS} grid gap-8 lg:grid-cols-[minmax(0,320px)_1fr] lg:items-start`}>
          <div>{freeOfferCard}</div>
          <div>
            <p className={LANDING_EYEBROW_CLASS}>No card required</p>
            <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Start with free learning</h2>
            <p className={`mt-4 ${LANDING_LEAD_CLASS}`}>
              Free courses sit in the same catalogue. Open the{' '}
              <Link href={FREE_OFFER.resourcesHref} className="font-semibold text-[#146fc2] underline-offset-2 hover:underline">
                Free Resources
              </Link>{' '}
              page for government guides on moisture, flooding, and mould — open licences only.
            </p>
            <Link
              href="/courses"
              className="mt-8 inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-800 hover:border-[#2490ed]/35"
            >
              View all courses
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-14 md:py-20" aria-label="Frequently asked questions">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>FAQ</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Pricing questions</h2>
          <div className="mt-10 flex flex-col divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-[#fafbfc] px-6 shadow-sm">
            {faqItems.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-slate-900 hover:text-[#146fc2]">
                  {item.question}
                  <span
                    className="shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-45"
                    aria-hidden
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-center text-xs text-slate-600">
            Prices in AUD. GST included. Questions?{' '}
            <Link href="/contact" className="font-medium text-[#146fc2] underline">
              Contact CARSI
            </Link>
            .
          </p>
        </div>
      </section>

      <PublicConversionJourneyBand
        headline="Found the right plan?"
        subline="Jump into the catalogue, lock in a pathway sequence, or enrol in yearly membership when checkout is open."
      />
    </>
  );
}