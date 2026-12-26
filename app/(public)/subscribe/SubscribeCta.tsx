'use client';

import Link from 'next/link';
import { useState } from 'react';

import { MembershipCommercialBlock } from '@/components/membership/MembershipCommercialBlock';
import { apiClient, ApiClientError } from '@/lib/api/client';
import {
  MEMBERSHIP_CHECKOUT_TRY_AGAIN_DETAIL,
  MEMBERSHIP_STRIPE_PRICE_NOT_READY_DETAIL,
} from '@/lib/lms/membership-checkout-messages';
import { membershipPrimaryCtaLabel } from '@/lib/lms/membership-offer-copy';
import { createMembershipCheckout } from '@/lib/membership-checkout';
import { membershipSignupPath } from '@/lib/membership-signup-path';
import type { MembershipDecisionReason } from '@/lib/server/entitlements';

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
      <>
        <span
          aria-disabled="true"
          className="flex w-full cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-50 py-3 text-sm font-semibold text-slate-500"
        >
          Coming soon
        </span>
        <p className="text-center text-xs text-slate-600">
          Yearly membership checkout is not available yet. Buy any course individually below in the
          meantime.
        </p>
      </>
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

  const controlClass =
    'flex min-h-12 w-full items-center justify-center rounded-lg bg-[#0f5fa8] py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5fa8] disabled:cursor-not-allowed disabled:opacity-60';

  if (reason == null) {
    return (
      <div className="space-y-6">
        <MembershipCommercialBlock />
        <div className="space-y-3">
          <Link href={membershipSignupPath()} className={controlClass}>
            {ctaLabel}
          </Link>
          <p className="text-center text-xs text-slate-600">
            Secure checkout via Stripe. GST included.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MembershipCommercialBlock />
      <div className="space-y-3">
        <button type="button" onClick={startCheckout} disabled={loading} className={controlClass}>
          {loading ? 'Starting…' : ctaLabel}
        </button>
        {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
        {operatorHint ? <p className="text-center text-xs text-slate-600">{operatorHint}</p> : null}
  );
}

function ActiveMembershipActions() {
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  async function openPortal() {
    setPortalLoading(true);
    setPortalError(null);
    try {
      const data = await apiClient.post<{ url?: string }>('/api/lms/subscription/portal', {
        return_url: `${window.location.origin}/subscribe`,
      });
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setPortalError('Billing portal is not available yet.');
    } catch (err) {
      setPortalError(
        err instanceof ApiClientError ? err.message : 'Could not open billing portal.'
      );
    } finally {
      setPortalLoading(false);
    }
  }

  return (
    <>
      <Link
        href="/dashboard/courses"
        className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1b7f48] py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        Browse your included courses
      </Link>
        href="/dashboard/membership"
        className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1b7f48] py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        Open Member HQ
        className="text-center text-sm text-[#146fc2] underline hover:text-[#0f5fa8] disabled:opacity-60"
      >
        {portalLoading ? 'Opening billing portal…' : 'Manage billing & payment method'}
      </button>
      {portalError ? <p className="text-center text-sm text-red-600">{portalError}</p> : null}
    </>
  );
}