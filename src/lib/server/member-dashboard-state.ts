import {
  CHECKOUT_RESERVATION_STATUS,
  getEntitlements,
  type Entitlements,
} from '@/lib/server/entitlements';

/**
 * What `/dashboard/membership` should show.
 *
 * Only `member` means the learner has a membership. `pending` means a checkout was opened or its
 * first payment is unfinished: it is NOT proof of payment, because the reservation is written
 * before Stripe is called, so no wording for it may say that money was received.
 */
export type MemberDashboardState = 'member' | 'pending' | 'lapsed' | 'none' | 'unavailable';

export function decideMemberDashboardState(
  ent: Pick<Entitlements, 'hasActiveMembership' | 'reason' | 'status'>
): MemberDashboardState {
  if (ent.hasActiveMembership) return 'member';
  if (ent.reason === 'lapsed') return 'lapsed';
  const status = ent.status?.trim().toLowerCase();
  if (status === CHECKOUT_RESERVATION_STATUS || status === 'incomplete') return 'pending';
  // A status we do not recognise is not "you never joined": say we could not check.
  if (ent.reason === 'unknown') return 'unavailable';
  return 'none';
}

/**
 * True once an unpaid reservation has outlived its Stripe session. The row stays behind when the
 * buyer walks away, so without this they would see "checking your membership" for ever.
 */
async function reservationExpired(userId: string, now: Date): Promise<boolean> {
  const { prisma } = await import('@/lib/prisma');
  const { CHECKOUT_RESERVATION_TTL_MS } =
    await import('@/lib/server/membership-checkout-reservation');
  const row = await prisma.lmsSubscription.findUnique({
    where: { userId },
    select: { status: true, updatedAt: true },
  });
  return (
    row?.status === CHECKOUT_RESERVATION_STATUS &&
    now.getTime() - row.updatedAt.getTime() > CHECKOUT_RESERVATION_TTL_MS
  );
}

/** A failed lookup is `unavailable`, never `none`: a paying member must not be told to buy. */
export async function getMemberDashboardState(
  userId: string,
  now: Date = new Date()
): Promise<MemberDashboardState> {
  try {
    const state = decideMemberDashboardState(await getEntitlements(userId, { throwOnError: true }));
    return state === 'pending' && (await reservationExpired(userId, now)) ? 'none' : state;
  } catch (error) {
    console.error('[member-dashboard] membership lookup failed:', error);
    return 'unavailable';
  }
}
