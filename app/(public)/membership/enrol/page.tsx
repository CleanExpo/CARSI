import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';

import { SubscribeCta } from '../../subscribe/SubscribeCta';
import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { MembershipOfferSchema } from '@/components/seo';
import { membershipEnrolPath } from '@/lib/seo/enrol-links';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import {
  INDIVIDUAL_MEMBERSHIP,
  annualPriceLabel,
  membershipAmountAud,
} from '@/lib/lms/membership-prices';
import { INDIVIDUAL_TIERS } from '@/lib/lms/pricing-tiers';
import { getEntitlements, type MembershipDecisionReason } from '@/lib/server/entitlements';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';
import { verifyActiveSession } from '@/lib/server/user-active-cache';

export const dynamic = 'force-dynamic';

const TERMS =
  INDIVIDUAL_TIERS.find((tier) => tier.id === 'pro_annual')?.description ??
  'Yearly membership for one learner.';

export const metadata: Metadata = {
  title: 'Enrol in yearly membership',
  description:
    'Start CARSI yearly membership. The same checkout as the membership page, with the published yearly price.',
  alternates: { canonical: membershipEnrolPath() },
};

async function loadMembershipReason(): Promise<MembershipDecisionReason | null> {
  if (!subscriptionsEnabled()) return null;
  const jar = await cookies();
  const token = jar.get('auth_token')?.value ?? jar.get('carsi_token')?.value;
  if (!token) return null;
  const claims = await verifyActiveSession(token);
  if (!claims?.sub) return null;
  return (await getEntitlements(claims.sub)).reason;
}

export default async function MembershipEnrolPage() {
  const enabled = subscriptionsEnabled();
  const reason = await loadMembershipReason();
  const price = membershipAmountAud(INDIVIDUAL_MEMBERSHIP);
  const enrolUrl = `${getPublicSiteUrl()}${membershipEnrolPath()}`;

  return (
    <section className="bg-white">
      <MembershipOfferSchema
        priceAud={price}
        url={enrolUrl}
        available={enabled}
        description={TERMS}
      />
      <div className={`${PUBLIC_SHELL_INNER_CLASS} max-w-xl py-16 md:py-20`}>
        <p className={LANDING_EYEBROW_CLASS}>Membership</p>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950">
          Enrol in yearly membership
        </h1>
        <p className="mt-5 font-[family-name:var(--font-display)] text-4xl font-semibold text-slate-950">
          {annualPriceLabel(INDIVIDUAL_MEMBERSHIP)}
        </p>
        <p className={`mt-4 ${LANDING_LEAD_CLASS}`}>{TERMS} GST included.</p>
        <div className="mt-8 flex max-w-sm flex-col gap-3">
          <Suspense
            fallback={
              <span className="flex w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 py-3 text-sm font-semibold text-slate-500">
                Loading…
              </span>
            }
          >
            <SubscribeCta enabled={enabled} reason={reason} />
          </Suspense>
        </div>
        <p className="mt-6 text-sm text-slate-600">
          <Link href="/pricing" className="font-semibold text-[#146fc2] underline">
            Pricing
          </Link>
          {' · '}
          <Link href="/courses" className="font-semibold text-[#146fc2] underline">
            Browse courses
          </Link>
        </p>
      </div>
    </section>
  );
}
