/**
 * Sync individual yearly membership into Postgres when the buyer lands on
 * `/subscribe/success` — so local dev works without `stripe listen`, and the
 * welcome screen sees `active` / `trialing` before Member HQ loads.
 *
 * Webhook delivery remains the source of truth in production; this is idempotent
 * via `upsertSubscription` on the Stripe subscription id.
 */
import type Stripe from 'stripe';

import { getStripeClient } from '@/lib/api/stripe';
import { resolveUnfulfilledPayment } from '@/lib/server/payment-integrity-ledger';
import { refreshSubscriptionFromStripe } from '@/lib/server/subscription-webhook';

/** Must match `app/api/lms/subscription/checkout/route.ts` metadata.source */
export const INDIVIDUAL_MEMBERSHIP_CHECKOUT_SOURCE = 'carsi-pro-annual';

function subscriptionIdFromSession(session: Stripe.Checkout.Session): string | undefined {
  const raw = session.subscription;
  if (!raw) return undefined;
  return typeof raw === 'string' ? raw : raw.id;
}

export function isIndividualMembershipCheckoutSession(session: Stripe.Checkout.Session): boolean {
  return (
    session.mode === 'subscription' &&
    session.metadata?.source === INDIVIDUAL_MEMBERSHIP_CHECKOUT_SOURCE
  );
}

export async function syncIndividualMembershipFromCheckoutSession(
  session: Stripe.Checkout.Session
): Promise<void> {
  if (!isIndividualMembershipCheckoutSession(session)) return;
  const paid =
    session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
  if (!paid) return;
  if (!process.env.STRIPE_SECRET_KEY?.trim() || !process.env.DATABASE_URL?.trim()) return;

  const subscriptionId = subscriptionIdFromSession(session);
  if (!subscriptionId) return;

  try {
    await refreshSubscriptionFromStripe(subscriptionId, new Date());
    await resolveUnfulfilledPayment(subscriptionId);
    if (session.id) await resolveUnfulfilledPayment(session.id);
  } catch (err) {
    console.error('[membership-checkout-sync] failed:', err);
  }
}

/** Expand subscription on retrieve when the session only returned an id. */
export async function retrieveCheckoutSessionForMembershipSync(
  sessionId: string
): Promise<Stripe.Checkout.Session> {
  return getStripeClient().checkout.sessions.retrieve(sessionId, {
    expand: ['subscription'],
  });
}
