'use client';

import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { COACHING_CTA_EVENT } from '@/lib/analytics/carsi-events';
import { apiClient, ApiClientError } from '@/lib/api/client';
import { coachingPortalPath } from '@/lib/coaching-portal/coaching-portal-paths';
import {
  carsiCoachingMonthlyPath,
  carsiCoachingMonthlyPriceLabel,
} from '@/lib/marketing/carsi-coaching-monthly';
import { registerPathWithNext } from '@/lib/membership-signup-path';

type CheckoutResponse = { url?: string; checkout_url?: string };

export function BusinessCoachingMonthlySubscribe({
  checkoutEnabled,
  className,
  placement = 'page',
}: {
  checkoutEnabled: boolean;
  className?: string;
  /** Which button on the page was used, for the coaching click report. */
  placement?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** They already pay for coaching, so the way forward is Billing, not another checkout. */
  const [hasSubscription, setHasSubscription] = useState(false);

  async function startCheckout() {
    setLoading(true);
    setError(null);
    setHasSubscription(false);
    try {
      const data = await apiClient.post<CheckoutResponse>('/api/coaching/monthly/checkout', {
        cancel_url: `${window.location.origin}${carsiCoachingMonthlyPath}?checkout=cancelled`,
      });
      const url = data.url ?? data.checkout_url;
      if (url) {
        window.location.href = url;
        return;
      }
      setError('Checkout is not available yet. Email support@carsi.com.au.');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        window.location.href = registerPathWithNext(`${carsiCoachingMonthlyPath}?checkout=resume`);
        return;
      }
      setHasSubscription(err instanceof ApiClientError && err.status === 409);
      const msg =
        err instanceof ApiClientError && err.message
          ? err.message
          : 'Checkout is not available yet. Email support@carsi.com.au.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  if (!checkoutEnabled) {
    return (
      <div className={className}>
        <Button
          type="button"
          size="lg"
          className="w-full rounded-full"
          variant="secondary"
          disabled
        >
          Checkout opening soon
        </Button>
        <p className="mt-3 text-center text-sm text-slate-600">
          Email{' '}
          <a href="mailto:support@carsi.com.au" className="text-[#146fc2] hover:underline">
            support@carsi.com.au
          </a>{' '}
          to join the next intake.
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <Button
        type="button"
        size="lg"
        variant="gradient"
        className="w-full rounded-full bg-[#146fc2] bg-none text-base font-semibold shadow-none hover:bg-[#0f5fa8]"
        disabled={loading}
        data-carsi-event={COACHING_CTA_EVENT}
        data-carsi-context={`coaching:checkout:${placement}`}
        onClick={() => void startCheckout()}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Starting secure checkout…
          </>
        ) : (
          `Start coaching — ${carsiCoachingMonthlyPriceLabel}`
        )}
      </Button>
      {error ? (
        <p role="alert" className="mt-3 text-center text-sm text-red-600">
          {error}{' '}
          {hasSubscription ? (
            <Link href={coachingPortalPath('/billing')} className="font-semibold underline">
              Open Billing
            </Link>
          ) : null}
        </p>
      ) : null}
      <p className="mt-3 text-center text-sm text-slate-600">
        Secure subscription via Stripe. GST included. Cancel anytime from billing.
      </p>
    </div>
  );
}
