/** Admin-granted memberships on a REAL PostgreSQL (`npm run test:pg`). Cleans up after itself. */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const TARGET = pgSuiteTarget(process.env);

if (!TARGET.runnable) {
  describe('granted membership (real PostgreSQL)', () => {
    if (TARGET.refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(TARGET.refusal ?? '');
      });
    } else {
      it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
    }
  });
}

describe.runIf(TARGET.runnable)('granted membership (real PostgreSQL)', async () => {
  const { prisma } = await import('@/lib/prisma');
  const { recordGrantedMembership } = await import('@/lib/server/membership-grant-record');
  const { getEntitlements } = await import('@/lib/server/entitlements');
  const granted = randomUUID();
  const paying = randomUUID();

  beforeAll(async () => {
    await prisma.lmsUser.createMany({
      data: [granted, paying].map((id) => ({
        id,
        email: `grant-${id}@example.test`,
        hashedPassword: 'provisional:x',
      })),
    });
    await prisma.lmsSubscription.create({
      data: { userId: paying, status: 'active', stripeSubscriptionId: `sub_${paying}` },
    });
  });

  afterAll(async () => {
    await prisma.lmsUser.deleteMany({ where: { id: { in: [granted, paying] } } });
    await prisma.$disconnect();
  });

  it('gives access for the year, and none after it', async () => {
    await expect(getEntitlements(granted)).resolves.toMatchObject({ reason: 'none' });
    const outcome = await recordGrantedMembership(granted);
    expect(outcome.kind).toBe('recorded');
    await expect(getEntitlements(granted)).resolves.toMatchObject({ hasActiveMembership: true });

    await expect(recordGrantedMembership(granted)).resolves.toMatchObject({ kind: 'recorded' });
    await prisma.lmsSubscription.update({
      where: { userId: granted },
      data: { currentPeriodEnd: new Date(Date.now() - 1000) },
    });
    await expect(getEntitlements(granted)).resolves.toMatchObject({ reason: 'lapsed' });
  });

  it('never touches a paying member’s Stripe link', async () => {
    await expect(recordGrantedMembership(paying)).resolves.toEqual({ kind: 'kept_existing' });
    await expect(
      prisma.lmsSubscription.findUnique({ where: { userId: paying } })
    ).resolves.toMatchObject({ status: 'active', stripeSubscriptionId: `sub_${paying}` });
  });
});
