/**
 * The membership record behind an admin-granted yearly membership.
 *
 * `grantYearlyMembership` used to write per-course enrolments only, so a granted member had no
 * `LmsSubscription` row: no "included in your membership" enrolment and no
 * access to courses published after the grant, although the welcome email promises 12 months of
 * full library access. This writes that row.
 *
 * The status is `granted`, not `active`. No Stripe event will ever end a granted membership, and
 * `active` is entitled without looking at the period end, so it would never lapse.
 * `decideMembershipEntitlement` ends `granted` at `currentPeriodEnd`.
 */
import { prisma } from '@/lib/prisma';
import { GRANTED_MEMBERSHIP_STATUS } from '@/lib/server/entitlements';
import { claimableWhere } from '@/lib/server/membership-checkout-reservation';

export type GrantRecordOutcome =
  /** The member now holds a granted membership until the returned date. */
  | { kind: 'recorded'; currentPeriodEnd: Date }
  /** A live Stripe membership, or a checkout open right now, holds the row. Left untouched. */
  | { kind: 'kept_existing' };

/** Twelve calendar months later. 29 February lands on 28 February, never 1 March. */
export function grantedMembershipEnd(from: Date): Date {
  const end = new Date(from);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  if (end.getUTCMonth() !== from.getUTCMonth()) end.setUTCDate(0);
  return end;
}

/**
 * Insert the row, or take over one that is provably not live. The takeover is one conditional
 * UPDATE, so a member who is paying (or part-way through paying) can never have their Stripe
 * link overwritten by a grant that raced it.
 *
 * Granting again restarts the 12 months from now, as the welcome email says; it does not stack.
 */
export async function recordGrantedMembership(
  userId: string,
  now: Date = new Date()
): Promise<GrantRecordOutcome> {
  const currentPeriodEnd = grantedMembershipEnd(now);
  const data = {
    status: GRANTED_MEMBERSHIP_STATUS,
    currentPeriodEnd,
    cancelAtPeriodEnd: false,
    // Detach any old subscription, and make its late events stale (see severOldSubscription).
    stripeSubscriptionId: null,
    statusEventAt: now,
  };

  try {
    await prisma.lmsSubscription.create({ data: { userId, ...data } });
    return { kind: 'recorded', currentPeriodEnd };
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== 'P2002') throw error;
  }

  const { count } = await prisma.lmsSubscription.updateMany({
    where: {
      userId,
      OR: [...claimableWhere(now).OR, { status: GRANTED_MEMBERSHIP_STATUS }],
    },
    data,
  });
  return count === 1 ? { kind: 'recorded', currentPeriodEnd } : { kind: 'kept_existing' };
}
