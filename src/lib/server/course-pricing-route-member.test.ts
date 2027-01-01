import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ session: vi.fn(), member: vi.fn() }));
vi.mock('@/lib/server/user-active-cache', () => ({ verifyActiveSession: mocks.session }));
vi.mock('@/lib/server/entitlements', () => ({ getEntitlements: mocks.member }));
vi.mock('@/lib/server/course-catalog-sync', () => ({
  getOrCreateCourseBySlug: vi.fn(async () => ({
    id: 'c1',
    slug: 'example',
    title: 'Example',
    priceAud: 149,
    isFree: false,
    status: 'published',
  })),
}));
vi.mock('@/lib/server/user-discounts', () => ({
  findActiveUserDiscount: vi.fn(async () => null),
  computeDiscountedAud: (n: number) => n,
}));

const { GET } = await import('../../../app/api/lms/courses/[slug]/pricing/route');

describe('GET /api/lms/courses/[slug]/pricing for members', () => {
  it.each([true, false])('member %s: flags the course and keeps the real price', async (member) => {
    process.env.DATABASE_URL = 'postgres://test';
    mocks.session.mockResolvedValue({ sub: 'u1' });
    mocks.member.mockResolvedValue({ hasActiveMembership: member });
    const req = new NextRequest('https://carsi.example.test/api/lms/courses/example/pricing', {
      headers: { cookie: 'carsi_session=x; session=x; auth_token=x' },
    });
    const res = await GET(req, { params: Promise.resolve({ slug: 'example' }) });
    expect(await res.json()).toMatchObject({
      payableAud: 149,
      listPriceAud: 149,
      isFree: false,
      included_in_membership: member,
    });
  });
});
