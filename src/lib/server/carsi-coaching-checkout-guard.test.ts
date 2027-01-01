import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findUnique: vi.fn(), create: vi.fn(), retrieve: vi.fn() }));
vi.mock('@/lib/api/stripe', () => ({
  getStripeClient: () => ({ subscriptions: { retrieve: m.retrieve } }),
}));
vi.mock('@/lib/server/durable-rate-limit', () => ({
  applyDurableRateLimit: vi.fn(async () => ({ ok: true, remaining: 1, resetAt: 0 })),
  retryAfterSeconds: () => '1',
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { carsiCoachingMonthlySubscription: { findUnique: m.findUnique } },
}));
vi.mock('@/lib/server/auth-from-request', () => ({
  getSessionClaimsFromRequest: vi.fn(async () => ({ sub: 'u1', email: 'a@example.test' })),
}));
vi.mock('@/lib/server/carsi-coaching-monthly-checkout', () => ({
  createCarsiCoachingMonthlyCheckoutSession: m.create,
}));

const { POST } = await import('../../../app/api/coaching/monthly/checkout/route');
const call = () =>
  POST(
    new NextRequest('http://localhost:3000/api/coaching/monthly/checkout', {
      method: 'POST',
      body: '{}',
    })
  );
const DAY = 86_400_000;

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://test:test@127.0.0.1:5432/test');
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_placeholder');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  m.findUnique.mockReset();
  m.retrieve.mockReset();
  m.create.mockReset().mockResolvedValue({ checkout_url: 'https://stripe.test/x' });
});

describe('POST /api/coaching/monthly/checkout: one subscription per person', () => {
  it.each([
    ['active', null],
    ['trialing', null],
    ['past_due', new Date(Date.now() - DAY)],
  ])('refuses a second checkout while %s', async (status, currentPeriodEnd) => {
    m.findUnique.mockResolvedValue({ status, currentPeriodEnd });
    const res = await call();
    expect(res.status).toBe(409);
    expect(m.create).not.toHaveBeenCalled();
  });

  it('opens no checkout when the subscription cannot be checked', async () => {
    m.findUnique.mockRejectedValue(new Error('db down'));
    expect((await call()).status).toBe(503);
    expect(m.create).not.toHaveBeenCalled();
  });

  // Access is gone, but Stripe may still be trying the card: a new checkout would bill twice.
  it.each([
    ['unpaid', 'active', 409],
    ['unpaid', 'unpaid', 409],
    ['past_due', 'past_due', 409],
    ['unpaid', 'canceled', 200],
    ['past_due', 'incomplete_expired', 200],
  ])('our row %s, Stripe says %s: %i', async (status, atStripe, expected) => {
    m.findUnique.mockResolvedValue({
      status,
      currentPeriodEnd: new Date(Date.now() - 60 * DAY),
      stripeSubscriptionId: 'sub_1',
    });
    m.retrieve.mockResolvedValue({ status: atStripe });
    const res = await call();
    expect(res.status).toBe(expected);
    expect(m.create).toHaveBeenCalledTimes(expected === 200 ? 1 : 0);
  });

  it('opens no checkout when Stripe cannot say whether the old subscription has ended', async () => {
    m.findUnique.mockResolvedValue({ status: 'unpaid', stripeSubscriptionId: 'sub_1' });
    m.retrieve.mockRejectedValue(new Error('stripe down'));
    expect((await call()).status).toBe(503);
    expect(m.create).not.toHaveBeenCalled();
  });

  it.each([
    ['a new customer', null],
    ['a cancelled one', { status: 'canceled', currentPeriodEnd: new Date(Date.now() + DAY) }],
  ])('lets %s subscribe', async (_name, row) => {
    m.findUnique.mockResolvedValue(row);
    expect((await call()).status).toBe(200);
    expect(m.create).toHaveBeenCalledTimes(1);
  });
});
