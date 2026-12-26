'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { MemberBillingPortalButton } from '@/components/membership/MemberBillingPortalButton';
import { MembershipCommercialBlock } from '@/components/membership/MembershipCommercialBlock';
import { ApiClientError } from '@/lib/api/client';
import {
  MEMBERSHIP_CHECKOUT_TRY_AGAIN_DETAIL,
  MEMBERSHIP_STRIPE_PRICE_NOT_READY_DETAIL,
} from '@/lib/lms/membership-checkout-messages';
import { membershipPrimaryCtaLabel } from '@/lib/lms/membership-offer-copy';
import { createMembershipCheckout } from '@/lib/membership-checkout';
import { YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';
import { membershipSignupPath } from '@/lib/membership-signup-path';
import type { MembershipDecisionReason } from '@/lib/server/entitlements';
import { cn } from '@/lib/utils';

const btnPrimary =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#146fc2] px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_-12px_rgba(20,111,194,0.55)] transition hover:bg-[#0f5fa8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146fc2] disabled:cursor-not-allowed disabled:opacity-60';

const btnSecondary =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-[#146fc2]/40 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146fc2]';

const btnSuccess =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1b7f48] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#166b3c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b7f48]';

/**
 * Membership CTA. When the feature flag is off it renders the exact WS0
 * "coming soon" affordance. When on, it reflects the learner's real status and
 * starts a `mode: 'subscription'` Stripe Checkout for those who need to
 * subscribe or renew.
 */
export function SubscribeCta({
  enabled,
  reason,
}: {
  enabled: boolean;
  reason: MembershipDecisionReason | null;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operatorHint, setOperatorHint] = useState<string | null>(null);
  const ctaLabel = membershipPrimaryCtaLabel(reason);

  if (!enabled) {
    return (
      <div className="space-y-4">
        <span
          aria-disabled="true"
          className={cn(btnSecondary, 'cursor-not-allowed text-slate-500')}
        >
          Coming soon
        </span>
        <p className="text-center text-sm leading-relaxed text-slate-600">
          Yearly membership checkout is not available yet. You can still purchase any course
          individually from the{' '}
          <Link href="/courses" className="font-semibold text-[#146fc2] hover:underline">
            course catalogue
          </Link>
          .
        </p>
      </div>
    );
  }

  if (reason === 'active' || reason === 'grace') {
    return <ActiveMembershipActions />;
  }

  async function startCheckout() {
    setLoading(true);
    setError(null);
    setOperatorHint(null);
    try {
      const url = await createMembershipCheckout();
      if (url) {
        window.location.href = url;
        return;
      }
      setError(MEMBERSHIP_STRIPE_PRICE_NOT_READY_DETAIL);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        window.location.href = membershipSignupPath();
        return;
      }
      let msg = MEMBERSHIP_CHECKOUT_TRY_AGAIN_DETAIL;
      if (err instanceof ApiClientError && err.message) {
        msg = err.message;
      }
      setError(msg);
      if (err instanceof ApiClientError && typeof err.payload?.operator_hint === 'string') {
        setOperatorHint(err.payload.operator_hint);
      }
    } finally {
      setLoading(false);
    }
  }

  if (reason == null) {
    return (
      <div className="space-y-6">
        <MembershipCommercialBlock className="rounded-xl border border-slate-100 bg-slate-50/80 p-4" />
        <div className="space-y-3">
          <Link href={membershipSignupPath()} className={btnPrimary}>
            {ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <p className="text-center text-xs leading-relaxed text-slate-500">
            Secure checkout via Stripe · GST included ·{' '}
            <Link href="/terms" className="font-medium text-[#146fc2] hover:underline">
              subscription terms
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MembershipCommercialBlock className="rounded-xl border border-slate-100 bg-slate-50/80 p-4" />
      <div className="space-y-3">
        <button type="button" onClick={startCheckout} disabled={loading} className={btnPrimary}>
          {loading ? 'Starting secure checkout…' : ctaLabel}
          {!loading ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
        </button>
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-sm text-red-800">
            {error}
          </p>
        ) : null}
        {operatorHint ? <p className="text-center text-xs text-slate-500">{operatorHint}</p> : null}
        <p className="text-center text-xs leading-relaxed text-slate-500">
          Secure checkout via Stripe · GST included
        </p>
      </div>
    </div>
  );
}

function ActiveMembershipActions() {
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-[#9fdab8] bg-[#f1fbf5] px-3 py-2 text-sm font-medium text-[#1b5e37]">
        Your yearly membership is active. Every published course is included — enrol in each course
        you want to take.
      </p>
      <Link href="/dashboard/membership" className={btnSuccess}>
        Open Member HQ
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <Link href="/dashboard/courses" className={btnSecondary}>
        Browse included courses
      </Link>
      <MemberBillingPortalButton
        returnPath={YEARLY_MEMBERSHIP_HREF}
        className="mx-auto block text-center text-sm font-semibold text-[#146fc2] underline decoration-[#146fc2]/40 underline-offset-4 transition hover:text-[#0f5fa8] disabled:opacity-60"
      >
        Manage billing and payment method
      </MemberBillingPortalButton>
    </div>
  );
}