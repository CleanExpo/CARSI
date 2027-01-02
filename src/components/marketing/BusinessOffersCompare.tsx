import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import type { BusinessOffer, BusinessOfferId } from '@/lib/marketing/business-offers';
import { PageSection, PANEL_WHITE } from '@/components/marketing/page/PageSection';

/**
 * "Which one is right for you?" — the three CARSI business offers side by side, shown on each of
 * their sales pages so a buyer can tell the monthly subscription from the one-off event seat and the
 * per-seat meetup. Presentational only: offers come from `getBusinessOffers()`, which reads every
 * price from the same constants and event data the checkouts use.
 */
export function BusinessOffersCompare({
  offers,
  currentId,
}: {
  offers: BusinessOffer[];
  currentId: BusinessOfferId;
}) {
  return (
    <PageSection
      tone="blue"
      headingId="business-offers-compare-heading"
      title="Which one is right for you?"
      lead="CARSI runs three separate business programs. Compare what each costs and how often you pay before you book."
      size="md"
    >
      <ul className="grid gap-5 lg:grid-cols-3">
        {offers.map((offer) => {
          const isCurrent = offer.id === currentId;
          return (
            <li
              key={offer.id}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex flex-col ${PANEL_WHITE} ${isCurrent ? 'ring-2 ring-[#146fc2]' : ''}`}
            >
              <h3 className="text-lg font-semibold text-slate-950">{offer.name}</h3>
              <p className="mt-5 font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] text-slate-950">
                {offer.priceLabel}
              </p>
              <p className="mt-1 text-[15px] font-semibold text-[#146fc2]">{offer.cadence}</p>
              <dl className="mt-6 space-y-4 border-t border-slate-200 pt-6 text-[15px] leading-relaxed text-slate-600">
                <div>
                  <dt className="sr-only">Format</dt>
                  <dd>{offer.format}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-950">Best for</dt>
                  <dd>{offer.bestFor}</dd>
                </div>
              </dl>
              <div className="mt-auto pt-6">
                {isCurrent ? (
                  <p className="inline-flex min-h-11 items-center font-semibold text-slate-600">
                    You are on this page
                  </p>
                ) : (
                  <Link
                    href={offer.href}
                    className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#146fc2] underline-offset-4 hover:underline"
                  >
                    See {offer.name}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}
