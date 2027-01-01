import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  carsiCoachingMonthlySubscription: { findUnique: vi.fn() },
  carsiCoachingBusinessProfile: { findUnique: vi.fn() },
  carsiCoachingSession: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  carsiCoachingAssessment: { findFirst: vi.fn(), update: vi.fn() },
  carsiCoachingGrowthPlan: { upsert: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/server/carsi-coaching-learning-path', () => ({
  isCoachingMember: vi.fn(async () => true),
}));

const emailMember = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/carsi-coaching-session-emails', () => ({
  emailMemberAboutSession: emailMember,
}));

import {
  approveCoachingGrowthPlan,
  bookCoachingSession,
  cancelCoachingSession,
  completeCoachingSession,
  parseSessionBooking,
  reviewCoachingAssessment,
} from './carsi-coaching-member-delivery';

const SESSION = '11111111-1111-4111-8111-111111111111';
const soon = () => new Date(Date.now() + 86_400_000).toISOString();

beforeEach(() => {
  for (const table of Object.values(db)) for (const fn of Object.values(table)) fn.mockReset();
  db.carsiCoachingMonthlySubscription.findUnique.mockResolvedValue({
    status: 'active',
    currentPeriodEnd: null,
  });
  db.carsiCoachingBusinessProfile.findUnique.mockResolvedValue(null);
  db.carsiCoachingSession.findFirst.mockResolvedValue(null);
  db.carsiCoachingSession.updateMany.mockResolvedValue({ count: 1 });
  db.carsiCoachingSession.create.mockResolvedValue({ id: SESSION });
  emailMember.mockReset().mockResolvedValue(true);
});

describe('parseSessionBooking', () => {
  it.each([
    ['no time', {}],
    ['a time without a zone', { scheduledAt: '2099-01-01T10:00' }],
    ['a past time', { scheduledAt: '2020-01-01T10:00:00Z' }],
    ['a zero length', { scheduledAt: soon(), durationMinutes: 0 }],
    ['a javascript link', { scheduledAt: soon(), meetingUrl: 'javascript:alert(1)' }],
    ['a plain http link', { scheduledAt: soon(), meetingUrl: 'http://meet.test' }],
  ])('refuses %s', (_name, input) => {
    expect(parseSessionBooking(input).ok).toBe(false);
  });
});

describe('bookCoachingSession', () => {
  it('books a session for an active member', async () => {
    const scheduledAt = soon();
    await expect(
      bookCoachingSession('u1', { scheduledAt, meetingUrl: 'https://meet.test/a' })
    ).resolves.toEqual({ ok: true, emailed: true });
    expect(emailMember).toHaveBeenCalledWith('u1', SESSION, 'booked');
    expect(db.carsiCoachingSession.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      scheduledAt: new Date(scheduledAt),
      durationMinutes: 60,
      meetingUrl: 'https://meet.test/a',
      coachName: 'Phill McGurk',
    });
  });

  it.each([
    ['has never subscribed', null],
    ['was refunded', { status: 'unpaid', currentPeriodEnd: null }],
  ])('refuses someone who %s', async (_name, row) => {
    db.carsiCoachingMonthlySubscription.findUnique.mockResolvedValue(row);
    expect((await bookCoachingSession('u1', { scheduledAt: soon() })).ok).toBe(false);
    expect(db.carsiCoachingSession.create).not.toHaveBeenCalled();
  });

  it('does not book the same time twice', async () => {
    db.carsiCoachingSession.findFirst.mockResolvedValue({ id: SESSION });
    expect((await bookCoachingSession('u1', { scheduledAt: soon() })).ok).toBe(false);
    expect(db.carsiCoachingSession.create).not.toHaveBeenCalled();
  });
});

describe('changing a session', () => {
  it('completes it with the receipt the member reads', async () => {
    await expect(
      completeCoachingSession('u1', SESSION, {
        summary: ' Good call ',
        decisions: ['Raise prices', ' '],
      })
    ).resolves.toEqual({ ok: true, emailed: true });
    expect(emailMember).toHaveBeenCalledWith('u1', SESSION, 'completed');
    expect(db.carsiCoachingSession.updateMany).toHaveBeenCalledWith({
      where: { id: SESSION, userId: 'u1', status: 'scheduled' },
      data: {
        status: 'completed',
        customerSummary: 'Good call',
        decisionsJson: '["Raise prices"]',
        followUpAt: null,
      },
    });
  });

  it('stays saved, and says so, when the member could not be emailed', async () => {
    emailMember.mockResolvedValue(false);
    await expect(cancelCoachingSession('u1', SESSION)).resolves.toEqual({
      ok: true,
      emailed: false,
    });
  });

  it('refuses another member’s, finished or malformed session', async () => {
    db.carsiCoachingSession.updateMany.mockResolvedValue({ count: 0 });
    expect((await cancelCoachingSession('u1', SESSION)).ok).toBe(false);
    db.carsiCoachingSession.updateMany.mockClear();
    expect((await cancelCoachingSession('u1', 'nope')).ok).toBe(false);
    expect(emailMember).not.toHaveBeenCalled();
    expect(db.carsiCoachingSession.updateMany).not.toHaveBeenCalled();
  });
});

describe('assessment and plan', () => {
  it('reviews only a submitted assessment', async () => {
    db.carsiCoachingAssessment.findFirst.mockResolvedValue(null);
    expect((await reviewCoachingAssessment('u1', { feedback: 'Great' })).ok).toBe(false);

    db.carsiCoachingAssessment.findFirst.mockResolvedValue({ id: 'a1' });
    await expect(reviewCoachingAssessment('u1', { feedback: 'Great' })).resolves.toEqual({
      ok: true,
    });
    expect(db.carsiCoachingAssessment.update.mock.calls[0][0]).toMatchObject({
      where: { id: 'a1' },
      data: { status: 'reviewed', customerVisibleFeedback: 'Great' },
    });
  });

  it('approves a plan only when it has a focus', async () => {
    expect((await approveCoachingGrowthPlan('u1', { focusTitle: ' ' })).ok).toBe(false);
    expect(db.carsiCoachingGrowthPlan.upsert).not.toHaveBeenCalled();
    await expect(approveCoachingGrowthPlan('u1', { focusTitle: 'Quotes' })).resolves.toEqual({
      ok: true,
    });
    expect(db.carsiCoachingGrowthPlan.upsert.mock.calls[0][0].update).toMatchObject({
      status: 'approved',
      focusTitle: 'Quotes',
    });
  });
});
