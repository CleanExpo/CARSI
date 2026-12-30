import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findUnique: vi.fn(), create: vi.fn() }));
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

  it.each([
    ['a new customer', null],
    ['a cancelled one', { status: 'canceled', currentPeriodEnd: new Date(Date.now() + DAY) }],
  ])('lets %s subscribe', async (_name, row) => {
    m.findUnique.mockResolvedValue(row);
    expect((await call()).status).toBe(200);
    expect(m.create).toHaveBeenCalledTimes(1);
  });
});
