'use client';

import { Check, Plus } from 'lucide-react';
import Link from 'next/link';

import { BusinessCoachingMonthlySubscribe } from '@/components/ccw/BusinessCoachingMonthlySubscribe';
import { BUTTON_OUTLINE } from '@/components/marketing/buttons';
import {
  PageSection,
  PANEL_BODY,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import {
  carsiCoachingMonthlyPriceLabel,
  carsiCoachingProductName,
} from '@/lib/marketing/carsi-coaching-monthly';
import {
  carsiCoachingPortalPath,
  carsiCoachingMonthlyInclusions,
  publicCoachingOffer,
} from '@/lib/marketing/carsi-coaching-program';

function BillingBadge({ billing }: { billing: string }) {
  const labels: Record<string, string> = {
    monthly: 'Monthly',
    one_off: 'One-off',
    per_seat: 'Per seat',
    from: 'From',
    quarterly: 'Quarterly',
  };
  return <span className="text-sm text-slate-600">{labels[billing] ?? billing}</span>;
}

export function BusinessCoachingInclusionsSection() {
  return (
    <PageSection
      id="coaching-inclusions"
      headingId="coaching-inclusions-heading"
      title={`Everything in ${carsiCoachingMonthlyPriceLabel}`}
      lead="One subscription covers strategy, marketing, operations, training, AI, your monthly session with Phill, and full access to the Business Coaching Portal."
      size="md"
    >
      <div className="border-t border-slate-300">
        {carsiCoachingMonthlyInclusions.map((block) => (
          <div
            key={block.category}
            className="grid gap-6 border-b border-slate-300 py-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)] lg:gap-16"
          >
            <h3 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 md:text-3xl">
              {block.category}
            </h3>
            <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {block.items.map((item) => (
                <li key={item.title}>
                  <p className="text-lg font-semibold text-slate-950">{item.title}</p>
                  <p className={`mt-1 ${PANEL_BODY}`}>{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </PageSection>
  );
}

export function BusinessCoachingAddOnsSection({ checkoutEnabled }: { checkoutEnabled: boolean }) {
  // GP-734: only what can be bought today is listed; see publicCoachingOffer.
  const { addOns } = publicCoachingOffer();

  return (
    <PageSection id="coaching-addons" headingId="coaching-addons-heading" tone="blue">
      {addOns.length === 0 ? (
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
          <div>
            <SectionHead id="coaching-addons-heading" title="One clear price" />
            <p className="mt-6 max-w-md text-base leading-relaxed text-slate-700 md:text-lg">
              Create an account or sign in, then subscribe through secure checkout. Your coaching
              portal opens straight away.
            </p>
          </div>
          <div className={`${PANEL_WHITE} md:p-12`}>
            <p className="text-base font-semibold text-slate-600">{carsiCoachingProductName}</p>
            <p className="mt-3 font-[family-name:var(--font-display)] text-5xl leading-none font-semibold tracking-[-0.035em] text-slate-950 md:text-6xl">
              {carsiCoachingMonthlyPriceLabel}
            </p>
            <ul className="mt-8 border-t border-slate-200 text-base text-slate-700">
              {[
                'At least one live session with Phill each month',
                'Your own plan and monthly actions',
                'Full access to the coaching portal',
              ].map((line) => (
                <li key={line} className="flex gap-3 border-b border-slate-200 py-4">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#146fc2]" aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
            <BusinessCoachingMonthlySubscribe
              checkoutEnabled={checkoutEnabled}
              placement="pricing"
              className="mt-8"
            />
          </div>
        </div>
      ) : (
        <>
          <SectionHead
            id="coaching-addons-heading"
            title="Optional extras with clear pricing"
            lead={`The core program is ${carsiCoachingMonthlyPriceLabel}. Optional extras and their prices are below.`}
            size="md"
          />
          <div className="mt-10 overflow-hidden rounded-[1.75rem] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <th className="px-4 py-3 sm:px-6">Option</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="hidden px-4 py-3 md:table-cell">What it is</th>
                    <th className="px-4 py-3 text-right sm:px-6">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100 bg-[#eef5fb]/50">
                    <td className="px-4 py-4 font-semibold text-slate-950 sm:px-6">
                      {carsiCoachingProductName}
                      <span className="ml-2 rounded bg-[#146fc2] px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">
                        Included
                      </span>
                    </td>
                    <td className="px-4 py-4 font-semibold text-[#146fc2] tabular-nums">
                      {carsiCoachingMonthlyPriceLabel}
                    </td>
                    <td className="hidden px-4 py-4 text-slate-600 md:table-cell">
                      Full program + portal + monthly session
                    </td>
                    <td className="px-4 py-4 text-right sm:px-6">
                      <div className="inline-block min-w-[140px]">
                        <BusinessCoachingMonthlySubscribe
                          checkoutEnabled={checkoutEnabled}
                          placement="pricing"
                        />
                      </div>
                    </td>
                  </tr>
                  {addOns.map((addOn) => (
                    <tr key={addOn.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-4 font-medium text-slate-950 sm:px-6">
                        <span className="flex flex-wrap items-center gap-2">
                          <Plus className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                          {addOn.title}
                        </span>
                        <p className="mt-1 text-xs text-slate-500 md:hidden">{addOn.description}</p>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {addOn.priceLabel}
                        </span>
                        <div className="mt-1">
                          <BillingBadge billing={addOn.billing} />
                        </div>
                      </td>
                      <td className="hidden px-4 py-4 text-slate-600 md:table-cell">
                        {addOn.description}
                      </td>
                      <td className="px-4 py-4 text-right sm:px-6">
                        {addOn.href ? (
                          <a
                            href={addOn.href}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-[#146fc2] hover:underline"
                          >
                            {addOn.cta ?? 'View'}
                          </a>
                        ) : (
                          <span className="text-sm text-slate-500">{addOn.cta ?? 'Enquire'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </PageSection>
  );
}

export function BusinessCoachingPortalSection() {
  return (
    <PageSection id="coaching-portal" headingId="coaching-portal-heading" tone="soft">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHead id="coaching-portal-heading" title="Inside your coaching portal" size="md" />
          <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
            Subscribers get their own coaching portal, separate from My Learning, for the plan,
            monthly actions, and session prep between calls with Phill.
          </p>
          <Link href={carsiCoachingPortalPath} className={`mt-8 ${BUTTON_OUTLINE}`}>
            Already a member? Open the portal
          </Link>
        </div>
        <ul className="border-t border-slate-300">
          {publicCoachingOffer().portalFeatures.map((f) => (
            <li key={f.title} className="border-b border-slate-300 py-6">
              <h3 className="text-lg font-semibold text-slate-950">{f.title}</h3>
              <p className={`mt-1 ${PANEL_BODY}`}>{f.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </PageSection>
  );
}
