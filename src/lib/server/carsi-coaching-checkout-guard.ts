import {
  decideMembershipCheckout,
  type MembershipCheckoutDecision,
} from '@/lib/server/membership-checkout-guard';

/**
 * May this person open a Business Coaching checkout? A second subscription collapses onto the
 * same row (`userId` is unique) while Stripe bills both, exactly as for the yearly membership, so
 * the same rule applies: a live subscription refuses, and so does one we could not check.
 *
 * A cancelled member still inside a paid month may subscribe again: Stripe has ended the old
 * subscription, so there is nothing left to bill twice.
 */
export async function coachingCheckoutDecisionFor(
  userId: string,
  now: Date = new Date()
): Promise<MembershipCheckoutDecision> {
  if (!userId?.trim() || !process.env.DATABASE_URL?.trim()) {
    return { allowed: false, block: 'indeterminate' };
  }
  try {
    const { prisma } = await import('@/lib/prisma');
    const subscription = await prisma.carsiCoachingMonthlySubscription.findUnique({
      where: { userId },
      select: { status: true, currentPeriodEnd: true },
    });
    return decideMembershipCheckout({ subscription, lookupFailed: false }, now);
  } catch (error) {
    console.error('[coaching/monthly/checkout] subscription lookup failed:', error);
    return { allowed: false, block: 'indeterminate' };
  }
}
