import { describe, expect, it, vi } from 'vitest';

const refreshSubscriptionFromStripe = vi.fn(async () => {});
const resolveUnfulfilledPayment = vi.fn(async () => {});

vi.mock('@/lib/server/subscription-webhook', () => ({
  refreshSubscriptionFromStripe: (...a: unknown[]) => refreshSubscriptionFromStripe(...a),
}));

vi.mock('@/lib/server/payment-integrity-ledger', () => ({
  resolveUnfulfilledPayment: (...a: unknown[]) => resolveUnfulfilledPayment(...a),
}));

import {
  isIndividualMembershipCheckoutSession,
  syncIndividualMembershipFromCheckoutSession,
} from './membership-checkout-sync';

describe('membership-checkout-sync', () => {
  it('syncs a paid individual membership session', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    process.env.DATABASE_URL = 'postgres://local';
    refreshSubscriptionFromStripe.mockClear();
    await syncIndividualMembershipFromCheckoutSession({
      id: 'cs_test_1',
      mode: 'subscription',
      payment_status: 'paid',
      metadata: { source: 'carsi-pro-annual' },
      subscription: 'sub_test_1',
    } as never);
    expect(refreshSubscriptionFromStripe).toHaveBeenCalledWith('sub_test_1', expect.any(Date));
    expect(resolveUnfulfilledPayment).toHaveBeenCalledWith('sub_test_1');
    expect(resolveUnfulfilledPayment).toHaveBeenCalledWith('cs_test_1');
  });

  it('recognises membership checkout sessions', () => {
    expect(
      isIndividualMembershipCheckoutSession({
        mode: 'subscription',
        metadata: { source: 'carsi-pro-annual' },
      } as never)
    ).toBe(true);
    expect(
      isIndividualMembershipCheckoutSession({
        mode: 'payment',
        metadata: { source: 'carsi-pro-annual' },
      } as never)
    ).toBe(false);
  });
});
