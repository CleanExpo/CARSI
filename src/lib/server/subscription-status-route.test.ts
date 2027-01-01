import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ claims: vi.fn(), findUnique: vi.fn() }));
vi.mock('@/lib/server/auth-from-request', () => ({ getSessionClaimsFromRequest: mocks.claims }));
vi.mock('@/lib/server/subscriptions-flag', () => ({ subscriptionsEnabled: () => true }));
vi.mock('@/lib/prisma', () => ({
  prisma: { lmsSubscription: { findUnique: mocks.findUnique } },
}));

const { GET } = await import('../../../app/api/lms/subscription/status/route');
const call = () => GET(new NextRequest('https://carsi.example.test/api/lms/subscription/status'));

describe('GET /api/lms/subscription/status', () => {
  beforeEach(() => {
    process.env.DATABASE_URL = 'postgres://test';
    mocks.claims.mockResolvedValue({ sub: 'u1' });
  });

  it('says the check failed, and grants nothing, when the database cannot answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.findUnique.mockRejectedValueOnce(new Error('connection lost'));
    const res = await call();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ has_subscription: false, status_check_failed: true });
  });

  it('says there is no membership when there is no record', async () => {
    mocks.findUnique.mockResolvedValueOnce(null);
    const res = await call();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ has_subscription: false, reason: 'none' });
    expect(body).not.toHaveProperty('status_check_failed');
  });
});
