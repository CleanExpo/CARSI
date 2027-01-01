/**
 * Coaching delivery on a REAL PostgreSQL (`npm run test:pg`): what an
 * admin records is what the member's own portal then shows. No network. Cleans up after itself.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const TARGET = pgSuiteTarget(process.env);

if (!TARGET.runnable) {
  describe('coaching member delivery (real PostgreSQL)', () => {
    if (TARGET.refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(TARGET.refusal ?? '');
      });
    } else {
      it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
    }
  });
}

describe.runIf(TARGET.runnable)('coaching member delivery (real PostgreSQL)', async () => {
  const { prisma } = await import('@/lib/prisma');
  const delivery = await import('@/lib/server/carsi-coaching-member-delivery');
  const { loadCoachingPortalDashboard } =
    await import('@/lib/server/carsi-coaching-portal-dashboard');
  const { getCoachingMemberWorkspace } =
    await import('@/lib/server/carsi-coaching-member-workspace');
  const { coachingCheckoutDecisionFor } =
    await import('@/lib/server/carsi-coaching-checkout-guard');

  const memberId = randomUUID();
  const otherId = randomUUID();
  const email = `delivery-${memberId}@example.test`;
  const claims = { sub: memberId, email, full_name: 'Test Member', role: 'student' } as Parameters<
    typeof loadCoachingPortalDashboard
  >[0];

  beforeAll(async () => {
    await prisma.lmsUser.createMany({
      data: [memberId, otherId].map((id) => ({
        id,
        email: `delivery-${id}@example.test`,
        hashedPassword: 'provisional:x',
      })),
    });
    await prisma.carsiCoachingMonthlySubscription.createMany({
      data: [memberId, otherId].map((userId) => ({ userId, status: 'active' })),
    });
    await prisma.carsiCoachingBusinessProfile.create({
      data: { userId: memberId, completedAt: new Date(), onboardingSubmittedAt: new Date() },
    });
    await prisma.carsiCoachingAssessment.create({
      data: { userId: memberId, status: 'submitted', submittedAt: new Date(), responsesJson: '{}' },
    });
  });

  afterAll(async () => {
    await prisma.lmsUser.deleteMany({ where: { id: { in: [memberId, otherId] } } });
    await prisma.$disconnect();
  });

  it('takes a member from onboarding to active through the admin actions alone', async () => {
    expect((await loadCoachingPortalDashboard(claims)).homeState).toBe('onboarding');

    const scheduledAt = new Date(Date.now() + 86_400_000).toISOString();
    await expect(
      delivery.bookCoachingSession(memberId, { scheduledAt, meetingUrl: 'https://meet.test/a' })
    ).resolves.toMatchObject({ ok: true });
    // A later booking must not hide the next one.
    const later = new Date(Date.now() + 30 * 86_400_000).toISOString();
    await delivery.bookCoachingSession(memberId, { scheduledAt: later });
    const booked = await loadCoachingPortalDashboard(claims);
    expect(booked.homeState).toBe('assessment_pending');
    expect(booked.sessions.upcoming?.meetingUrl).toBe('https://meet.test/a');

    await delivery.reviewCoachingAssessment(memberId, { feedback: 'Strong start.' });
    await delivery.approveCoachingGrowthPlan(memberId, { focusTitle: 'Quote faster' });
    const active = await loadCoachingPortalDashboard(claims);
    expect(active.homeState).toBe('active');
    expect(active.assessment.status).toBe('reviewed');
    expect(active.plan.focusTitle).toBe('Quote faster');
  });

  it('loads the portal with starter actions saved under older ids', async () => {
    await prisma.carsiCoachingMonthlySubscription.update({
      where: { userId: otherId },
      data: {
        monthlyActionsJson: '[{"id":"welcome-1","title":"Draft your plan","status":"todo"}]',
      },
    });
    const dashboard = await loadCoachingPortalDashboard({ ...claims, sub: otherId });
    expect(dashboard.actions.items.map((a) => a.title)).toEqual(['Draft your plan']);
  });

  it('completes a session once, and never from another member’s page', async () => {
    const id = (await loadCoachingPortalDashboard(claims)).sessions.upcoming?.id;
    const receipt = { summary: 'Agreed the pricing plan.', decisions: ['Raise call-out fee'] };

    expect((await delivery.completeCoachingSession(otherId, id, receipt)).ok).toBe(false);
    expect((await delivery.completeCoachingSession(memberId, id, receipt)).ok).toBe(true);
    expect((await delivery.cancelCoachingSession(memberId, id)).ok).toBe(false);
    expect(
      (await getCoachingMemberWorkspace(memberId))?.sessions.find((s) => s.id === id)
    ).toMatchObject({
      status: 'completed',
      summary: receipt.summary,
      decisions: receipt.decisions,
    });
  });

  it('blocks a second coaching checkout for a live member', async () => {
    await expect(coachingCheckoutDecisionFor(memberId)).resolves.toEqual({
      allowed: false,
      block: 'already_subscribed',
    });
    await expect(coachingCheckoutDecisionFor(randomUUID())).resolves.toEqual({ allowed: true });
  });
});
