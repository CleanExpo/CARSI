import { HeroScene } from '@/components/marketing/scene/PageScene';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PricingTiers } from '@/components/pricing/PricingTiers';
import { BreadcrumbSchema, FAQSchema } from '@/components/seo';
import {
  INDIVIDUAL_TIERS,
  PER_COURSE_PRICE_FALLBACK_LABEL,
  perCoursePriceLabel,
} from '@/lib/lms/pricing-tiers';
import { FREE_OFFER } from '@/lib/pricing/free-offer';
import { pricingFaqs } from '@/lib/seo/answer-engine';
import { OG_IMAGES } from '@/lib/seo/og-image';
import { getPublicCatalogueFacts } from '@/lib/server/public-catalogue-facts';
import { subscriptionsEnabled, teamSubscriptionsEnabled } from '@/lib/server/subscriptions-flag';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

// The two flag readers (`subscriptionsEnabled()`, `teamSubscriptionsEnabled()`) read
// process.env at render time. Without this the
// page is statically prerendered at BUILD time and served s-maxage=31536000,
// so the flag's value is baked into the HTML and a run-time env var can never
// reach it — flipping the flag would require a full rebuild, which is exactly
// what the flag exists to avoid (see lib/server/subscriptions-flag.ts).
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const live = subscriptionsEnabled();
  const teamsLive = teamSubscriptionsEnabled();
  return {
    title: 'Pricing — Restoration Training Online',
    description: teamsLive
      ? 'Buy any CARSI course individually or choose yearly membership and Teams plans. Free courses and free resources, no card required.'
      : live
        ? 'Buy any CARSI course individually or choose yearly membership. Free courses and free resources, no card required. Team seats are sold per course.'
        : 'Buy any CARSI course individually — with IICRC CEC tracking and verified certificates. Free courses and free resources, no card required. Team seats are sold per course. Yearly membership is coming soon.',
    keywords: [
      'CARSI pricing',
      'restoration training membership',
      'IICRC CEC courses online',
      'building restoration courses Australia',
      'water damage training course',
      'mould remediation online course',
    ],
    openGraph: {
      ...OG_LOCALE_FIELDS,
      images: OG_IMAGES,
      title: 'Pricing | CARSI — Restoration Training Online',
      description: teamsLive
        ? 'Free courses and resources, per-course enrolment, yearly membership, and Teams seat plans.'
        : live
          ? 'Free courses and resources, per-course enrolment and yearly membership. Team seats are sold per course.'
          : 'Free courses and resources, and per-course enrolment, available today. Team seats are sold per course. Yearly membership is coming soon.',
      type: 'website',
      url: 'https://carsi.com.au/pricing',
    },
    alternates: {
      canonical: 'https://carsi.com.au/pricing',
      types: { 'text/markdown': '/pricing.md' },
    },
  };
}

const breadcrumbs = [
  { name: 'Home', url: 'https://carsi.com.au' },
  { name: 'Pricing', url: 'https://carsi.com.au/pricing' },
];

export default async function PricingPage() {
  const live = subscriptionsEnabled();
  const teamsLive = teamSubscriptionsEnabled();
  const facts = await getPublicCatalogueFacts();
  const yearly = INDIVIDUAL_TIERS.find((t) => t.id === 'pro_annual');
  // Sourced answers (src/lib/seo/answer-engine.ts): one array for the visible FAQ and the
  // FAQPage JSON-LD; the per-course floor comes from the live catalogue.
  const faqItems = pricingFaqs({
    minPaidCoursePriceAud: facts.minPaidCoursePriceAud,
    membership: {
      priceAud: (yearly?.priceCents ?? 0) / 100,
      available: live,
      terms: yearly?.description ?? '',
    },
  });
  const perCourseLabel =
    perCoursePriceLabel(facts.minPaidCoursePriceAud) ?? PER_COURSE_PRICE_FALLBACK_LABEL;

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <FAQSchema questions={faqItems} />

      <main id="main-content" className="min-h-screen bg-[#f6f8fb] pb-14 text-slate-900">
        <section>
          <div className={PUBLIC_SHELL_INNER_CLASS}>
            <p className="mb-3 inline-flex rounded-full border border-[#b8dbfb] bg-white px-3 py-1 text-xs font-semibold text-[#146fc2]">
              Transparent CARSI access
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold text-slate-950 md:text-5xl">
              Membership &amp; Pricing
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
              {teamsLive
                ? 'Buy any course individually, unlock 100% access with yearly membership, or choose Teams seat plans for your crew.'
                : live
                  ? 'Buy any course individually or unlock 100% access with yearly membership. Team seats are sold per course.'
                  : 'Buy any course individually. Free courses and resources — no card required. Team seats are sold per course. Yearly membership is coming soon.'}
            </p>
            <p className="mt-4 max-w-2xl rounded-lg border border-[#b8dbfb] bg-[#eef7ff] px-4 py-3 text-sm leading-relaxed text-[#146fc2]">
              CARSI courses carry CARSI Southern Hemisphere Restoration Designations. CARSI does not
              deliver IICRC certification. IICRC certifications are obtained through schools and
              examinations approved by the IICRC.
            </p>
          </div>
          <HeroScene scene="team" />
        </section>

        <div className="mx-auto max-w-6xl px-4 pt-14 md:pt-20">
                    <section
            aria-label="Course guidance"
            className="mb-10 grid gap-5 rounded-xl border border-[#b8dbfb] bg-[#eef7ff] p-6 shadow-sm md:grid-cols-[1fr_auto] md:items-center"
          >
            <div>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.18em] text-[#146fc2] uppercase">
                Not sure what to buy or learn first?
              </p>
              <h2 className="text-xl font-semibold text-slate-950">
                Buying more than one course? Find your pathway first.
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                See which courses suit learners maintaining CECs, refreshing knowledge across
                multiple disciplines, or planning beginner through advanced study over time.{' '}
                <Link
                  href="/restoration-training-cost-australia"
                  className="font-medium text-[#146fc2] underline underline-offset-2 hover:text-[#0f5fa8]"
                >
                  What training costs in Australia
                </Link>{' '}
                (certification versus continuing education) is a separate page.{' '}
                <Link
                  href="/pathway"
                  className="font-medium text-[#146fc2] underline underline-offset-2 hover:text-[#0f5fa8]"
                >
                  Plan training for your role and compare annual costs
                </Link>
              </p>
            </div>
            <Link
              href="/pathways"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#146fc2] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0f5fa8]"
            >
              Find my pathway
            </Link>
          </section>

          <section
            aria-label="Facility management crews"
            className="mb-10 grid gap-5 rounded-xl border border-[#b8dbfb] bg-[#eef7ff] p-6 shadow-sm md:grid-cols-[1fr_auto] md:items-center"
          >
            <div>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.18em] text-[#146fc2] uppercase">
                Training more than one technician?
              </p>
              <h2 className="text-xl font-semibold text-slate-950">
                Hospital, aged-care and hotel crews
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                {teamsLive
                  ? 'Published team prices are below. The facility-management page maps those seats to the live site pathways and the employer proof-pack. Start a Teams plan below, or contact CARSI to plan a larger crew.'
                  : 'Buy team seats on any course: see Teams below. The facility-management page maps courses to the live site pathways and the employer proof-pack, or contact CARSI to plan a larger crew.'}
              </p>
            </div>
            <Link
              href="/industries/facility-management"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#146fc2] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0f5fa8]"
            >
              Facility management path
            </Link>
          </section>
          <PricingTiers
            subscriptionsEnabled={live}
            teamsEnabled={teamsLive}
            perCoursePriceLabel={perCourseLabel}
          />

          <section aria-label={FREE_OFFER.title} className="mb-16">
            <div className="mx-auto max-w-md">
              <MembershipCard
                title={FREE_OFFER.title}
                price="FREE"
                priceSuffix={FREE_OFFER.priceSuffix}
                features={[...FREE_OFFER.features]}
                cta={FREE_OFFER.cta}
                href={FREE_OFFER.href}
                tone="neutral"
              />
              <p className="mt-3 text-center text-sm text-slate-600">
                Or open the{' '}
                <Link
                  href={FREE_OFFER.resourcesHref}
                  className="font-medium text-[#146fc2] underline underline-offset-2"
                >
                  Free Resources page
                </Link>
                , with no account needed.
              </p>
            </div>
          </section>

          <section
            aria-label="Individual courses"
            className="mb-16 flex flex-col items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="mb-1 text-base font-semibold text-slate-950">Or pay per course</h2>
              <p className="text-sm text-slate-600">
                If you only need one specific course, individual enrolment is still available.
                Planning several courses? Membership gives full access.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[#b8dbfb] bg-[#eef7ff] px-5 py-2.5 text-sm font-semibold text-[#146fc2] transition-colors hover:bg-[#dceeff]"
            >
              View All Courses
            </Link>
          </section>

          <section aria-label="Frequently asked questions" className="mb-8">
            <h2 className="mb-6 text-2xl font-bold text-slate-950">Frequently Asked Questions</h2>
            <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-5 shadow-sm">
              {faqItems.map((item) => (
                <details key={item.question} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-slate-800 hover:text-slate-950">
                    {item.question}
                    <span
                      className="shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-45"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.answer}</p>
                </details>
              ))}
            </div>
          </section>

          <p className="text-center text-xs text-slate-600">
            Prices in AUD. GST included. Pay once per course. Managed via Stripe — secure payment
            processing.
            <br />
            Questions?{' '}
            <Link href="/contact" className="font-medium text-[#146fc2] underline">
              Contact the CARSI team
            </Link>
            .
          </p>
        </div>
      </main>
    </>
  );
}

function MembershipCard({
  title,
  price,
  priceSuffix,
  helper,
  features,
  cta,
  href,
  note,
  badge,
  tone,
}: {
  title: string;
  price: string;
  priceSuffix: string;
  helper?: string;
  features: string[];
  cta: string;
  href: string;
  note?: string;
  badge?: string;
  tone: 'neutral' | 'blue' | 'green';
}) {
  const isBlue = tone === 'blue';
  const isGreen = tone === 'green';

  return (
    <div
      className="relative flex flex-col rounded-lg border bg-white p-6 shadow-sm"
      style={{
        borderColor: isBlue ? '#b8dbfb' : isGreen ? '#9fdab8' : 'rgba(15,23,42,0.1)',
        background: isBlue ? '#f4faff' : isGreen ? '#f1fbf5' : '#ffffff',
      }}
    >
      {badge ? (
        <div className="absolute -top-3 left-6">
          <span className="rounded-md bg-[#1b7f48] px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase">
            {badge}
          </span>
        </div>
      ) : null}

      <div className="mb-6">
        <h2 className="mb-1 text-lg font-bold text-slate-950">{title}</h2>
        {tone !== 'neutral' ? (
          <p className="mb-3 inline-flex rounded-md border border-[#b8dbfb] bg-white px-2 py-1 text-[11px] font-semibold text-[#146fc2]">
            Includes 100% course access
          </p>
        ) : null}
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-bold text-slate-950">{price}</span>
          {price !== 'FREE' ? <span className="text-sm text-slate-500">{priceSuffix}</span> : null}
        </div>
        <p className="mt-1 text-xs text-slate-500">{helper ?? priceSuffix}</p>
      </div>

      <ul className="mb-8 flex flex-col gap-2.5 text-sm text-slate-600">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <span
              className="mt-0.5 shrink-0 font-semibold"
              style={{ color: isGreen ? '#1b7f48' : isBlue ? '#146fc2' : '#64748b' }}
            >
              ✓
            </span>
            {feature}
          </li>
        ))}
      </ul>

      <div className="mt-auto">
        <Link
          href={href}
          className="flex min-h-11 w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
          style={{
            background: isGreen ? '#1b7f48' : isBlue ? '#0f5fa8' : 'transparent',
            color: isGreen || isBlue ? '#ffffff' : '#146fc2',
            border: isGreen || isBlue ? 'none' : '1px solid rgba(15,95,168,0.35)',
          }}
        >
          {cta}
        </Link>
        {note ? <p className="mt-2 text-center text-xs text-slate-500">{note}</p> : null}
      </div>
    </div>
  );
}
