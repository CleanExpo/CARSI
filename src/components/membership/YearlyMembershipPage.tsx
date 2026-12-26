import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';

import { MembershipViewTracker } from '@/components/analytics/MembershipViewTracker';
import { MembershipHexHero } from '@/components/membership/MembershipHexHero';
import {
  MembershipClosingCta,
  MembershipLibrary,
  MembershipSteps,
} from '@/components/membership/MembershipLanding';
import { SubscribeCta } from '@/components/membership/SubscribeCta';
import { SubscribePlanSection } from '@/components/membership/SubscribePlanSection';
import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';
import { INDIVIDUAL_MEMBERSHIP, membershipAmountAud } from '@/lib/lms/membership-prices';
import { YEARLY_MEMBERSHIP_CANONICAL_URL } from '@/lib/membership-marketing';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';
import { OG_IMAGES } from '@/lib/seo/og-image';
import { getEntitlements, type Entitlements } from '@/lib/server/entitlements';
import { formatAnchorAud, getPaidCatalogueValue } from '@/lib/server/membership-value-anchor';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';
import { verifyActiveSession } from '@/lib/server/user-active-cache';

export const yearlyMembershipMetadata: Metadata = {
  title: 'Yearly Membership',
  description:
    'CARSI yearly membership — 100% access to all published courses for one learner for 12 months. GST included.',
  alternates: { canonical: YEARLY_MEMBERSHIP_CANONICAL_URL },
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'Yearly membership | CARSI',
    description:
      'One annual plan for every published CARSI course — professional restoration training with certificates and approved IICRC CEC where stated.',
    type: 'website',
    url: YEARLY_MEMBERSHIP_CANONICAL_URL,
  },
};

const PLAN = {
  name: 'Yearly membership',
  price: membershipAmountAud(INDIVIDUAL_MEMBERSHIP),
  suffix: 'AUD / year',
  helper: `About $${Math.round(membershipAmountAud(INDIVIDUAL_MEMBERSHIP) / 12)}/month · GST included`,
};

async function loadMembership(): Promise<Entitlements | null> {
  if (!subscriptionsEnabled()) return null;
  const jar = await cookies();
  const token = jar.get('auth_token')?.value ?? jar.get('carsi_token')?.value;
  if (!token) return null;
  const claims = await verifyActiveSession(token);
  if (!claims?.sub) return null;
  return getEntitlements(claims.sub);
}

function ValueAnchor({
  paidCatalogue,
}: {
  paidCatalogue: Awaited<ReturnType<typeof getPaidCatalogueValue>>;
}) {
  if (!paidCatalogue) return null;
  return (
    <p
      data-membership-value-anchor
      className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-700"
    >
      Bought separately:{' '}
      <span data-anchor-total className="font-semibold text-slate-950">
        {formatAnchorAud(paidCatalogue.totalCents)}
      </span>{' '}
      across {paidCatalogue.paidCourseCount} paid courses included in membership. Individual
      purchase remains available for any single course.
    </p>
  );
}

export async function YearlyMembershipPage() {
  const enabled = subscriptionsEnabled();
  const [membership, paidCatalogue] = await Promise.all([
    loadMembership(),
    getPaidCatalogueValue(),
  ]);
  const status = membership?.reason ?? null;

  return (
    <>
      <MembershipViewTracker checkoutEnabled={enabled} />
      <MembershipHexHero price={PLAN.price} />
      <SubscribePlanSection
        planName={PLAN.name}
        price={PLAN.price}
        suffix={PLAN.suffix}
        helper={PLAN.helper}
        status={status}
        periodEnd={membership?.currentPeriodEnd ?? null}
        valueAnchor={<ValueAnchor paidCatalogue={paidCatalogue} />}
        cta={
          <Suspense
            fallback={
              <span className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-3 text-sm font-semibold text-slate-500">
                Loading checkout…
              </span>
            }
          >
            <SubscribeCta enabled={enabled} reason={status} />
          </Suspense>
        }
      />
      <MembershipLibrary />
      <MembershipSteps price={PLAN.price} />
      <MembershipClosingCta />
      <p className="sr-only">
        Courses {APPROVED_FOR_IICRC_CECS} only where the IICRC has confirmed approval for that
        course.
      </p>
    </>
  );
}
