import type { Metadata } from 'next';
import Link from 'next/link';

import { PublicPricingPageContent } from '@/components/marketing/public-premium/PublicPricingPageContent';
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

      <main id="main-content" className="min-h-screen bg-white text-slate-900">
        <PublicPricingPageContent
          live={live}
          teamsLive={teamsLive}
          perCourseLabel={perCourseLabel}
          faqItems={faqItems}
          freeOfferCard={
            <MembershipCard
              title={FREE_OFFER.title}
              price="FREE"
              priceSuffix={FREE_OFFER.priceSuffix}
              features={[...FREE_OFFER.features]}
              cta={FREE_OFFER.cta}
              href={FREE_OFFER.href}
              tone="neutral"
            />
          }
        />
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
