import { getStripeClient } from '@/lib/api/stripe';
import {
  decideMembershipCheckout,
  type MembershipCheckoutBlock,
} from '@/lib/server/membership-checkout-guard';

export type CoachingCheckoutDecision =
  { allowed: true } | { allowed: false; block: MembershipCheckoutBlock | 'payment_due' };

/** Stripe has finished with a subscription in these states, so it can never bill again. */
const ENDED_AT_STRIPE = ['canceled', 'incomplete_expired'];

/**
 * May this person open a Business Coaching checkout? A second subscription collapses onto the
 * same row (`userId` is unique) while Stripe bills both, exactly as for the yearly membership, so
 * the same rule applies: a live subscription refuses, and so does one we could not check.
 *
 * Losing access is not the same as the subscription having ended. Past the grace period, or after
 * a refund, our row says `past_due` or `unpaid` while Stripe may still be trying the card, and a
 * new checkout would bill the member twice. For those two only, Stripe is asked. A cancelled
 * member may subscribe again at once: there is nothing left to bill twice.
 */
export async function coachingCheckoutDecisionFor(
  userId: string,
  now: Date = new Date()
): Promise<CoachingCheckoutDecision> {
  if (!userId?.trim() || !process.env.DATABASE_URL?.trim()) {
    return { allowed: false, block: 'indeterminate' };
  }
  try {
    const { prisma } = await import('@/lib/prisma');
    const subscription = await prisma.carsiCoachingMonthlySubscription.findUnique({
      where: { userId },
      select: { status: true, currentPeriodEnd: true, stripeSubscriptionId: true },
    });
    const decision = decideMembershipCheckout({ subscription, lookupFailed: false }, now);
    if (
      decision.allowed &&
      subscription?.stripeSubscriptionId &&
      ['past_due', 'unpaid'].includes(subscription.status)
    ) {
      const atStripe = await getStripeClient().subscriptions.retrieve(
        subscription.stripeSubscriptionId
      );
      if (!ENDED_AT_STRIPE.includes(atStripe.status)) {
        return { allowed: false, block: 'payment_due' };
      }
    }
    return decision;
  } catch (error) {
    console.error('[coaching/monthly/checkout] subscription lookup failed:', error);
    return { allowed: false, block: 'indeterminate' };
  }
}
