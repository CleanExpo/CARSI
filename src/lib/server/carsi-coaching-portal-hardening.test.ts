/** What a member can send the coaching portal, and what they are told when an email fails. */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  subscription: { findUnique: vi.fn(), updateMany: vi.fn() },
  profile: { findUnique: vi.fn(), updateMany: vi.fn(), upsert: vi.fn() },
  assessment: { findFirst: vi.fn(), updateMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  session: { findMany: vi.fn(), updateMany: vi.fn() },
  sendEmail: vi.fn(),
  portal: vi.fn(),
  limited: { ok: true, remaining: 1, resetAt: 0 },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    carsiCoachingMonthlySubscription: h.subscription,
    carsiCoachingBusinessProfile: h.profile,
    carsiCoachingAssessment: h.assessment,
    carsiCoachingSession: h.session,
  },
}));
vi.mock('@/lib/server/auth-from-request', () => ({
  getSessionClaimsFromRequest: vi.fn(async () => ({
    sub: 'u1',
    email: 'member@example.test',
    full_name: 'Test Member',
    role: 'student',
  })),
}));
vi.mock('@/lib/server/email', () => ({ sendEmail: h.sendEmail }));
vi.mock('@/lib/server/durable-rate-limit', () => ({
  applyDurableRateLimit: vi.fn(async () => h.limited),
  retryAfterSeconds: () => '60',
}));
vi.mock('@/lib/api/stripe', () => ({ createPortalSession: h.portal }));
vi.mock('@/lib/server/carsi-coaching-learning-path', () => ({
  assignLearningPathFromAssessment: vi.fn(),
}));
vi.mock('@/lib/server/carsi-coaching-onboarding-brief', () => ({
  generateAndStoreOnboardingCoachBrief: vi.fn(),
}));

const route = (name: string) => import(`../../../app/api/coaching/portal/${name}/route.ts`);
const req = (method: string, body: unknown = {}) =>
  new NextRequest('http://localhost:3000/x', { method, body: JSON.stringify(body) });
const LONG = 'x'.repeat(5001);
const SESSION = '11111111-1111-4111-8111-111111111111';

const active = { status: 'active', currentPeriodEnd: null, stripeCustomerId: 'cus_1' };
const lapsed = {
  status: 'unpaid',
  currentPeriodEnd: new Date('2020-01-01'),
  stripeCustomerId: 'cus_1',
};

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_placeholder');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const table of [h.subscription, h.profile, h.assessment, h.session]) {
    for (const fn of Object.values(table)) fn.mockReset();
  }
  h.subscription.findUnique.mockResolvedValue(active);
  h.subscription.updateMany.mockResolvedValue({ count: 1 });
  h.session.updateMany.mockResolvedValue({ count: 1 });
  h.sendEmail.mockReset().mockResolvedValue({ sent: true });
  h.portal.mockReset().mockResolvedValue({ url: 'https://billing.stripe.test' });
  h.limited = { ok: true, remaining: 1, resetAt: 0 };
});

describe('billing', () => {
  it('opens for a member whose payment failed, who has no other way to fix the card', async () => {
    h.subscription.findUnique.mockResolvedValue(lapsed);
    const res = await (await route('billing')).POST(req('POST'));
    expect(res.status).toBe(200);
    expect(h.portal.mock.calls[0][0].customer).toBe('cus_1');
  });

  it('refuses someone who never subscribed', async () => {
    h.subscription.findUnique.mockResolvedValue(null);
    expect((await (await route('billing')).POST(req('POST'))).status).toBe(403);
    expect(h.portal).not.toHaveBeenCalled();
  });
});

describe('sessions', () => {
  it('needs an active subscription to change prep, and only touches a scheduled session', async () => {
    const { PATCH } = await route('sessions');
    const body = { sessionId: SESSION, prep: { discuss: 'Pricing', extra: 'dropped' } };
    h.subscription.findUnique.mockResolvedValue(lapsed);
    expect((await PATCH(req('PATCH', body))).status).toBe(403);
    expect(h.session.updateMany).not.toHaveBeenCalled();

    h.subscription.findUnique.mockResolvedValue(active);
    expect((await PATCH(req('PATCH', body))).status).toBe(200);
    expect(h.session.updateMany).toHaveBeenCalledWith({
      where: { id: SESSION, userId: 'u1', status: 'scheduled' },
      data: { prepResponsesJson: '{"progress":"","challenges":"","discuss":"Pricing"}' },
    });
    expect((await PATCH(req('PATCH', { sessionId: 'nope' }))).status).toBe(404);
  });

  it('hides the meeting link from someone whose access has ended', async () => {
    h.session.findMany.mockResolvedValue([
      {
        id: SESSION,
        scheduledAt: new Date(),
        durationMinutes: 60,
        meetingUrl: 'https://meet.test/a',
      },
    ]);
    const { GET } = await route('sessions');
    const link = async () =>
      (await (await GET(new NextRequest('http://localhost:3000/x'))).json()).sessions[0].meetingUrl;
    expect(await link()).toBe('https://meet.test/a');
    h.subscription.findUnique.mockResolvedValue(lapsed);
    expect(await link()).toBeNull();
  });
});

describe('input limits', () => {
  it('refuses oversized text instead of storing it or failing', async () => {
    for (const [name, method, body] of [
      ['me', 'PATCH', { horizontalSummary: LONG }],
      ['assessment', 'PATCH', { responses: { owner_role: LONG } }],
      ['profile', 'PATCH', { businessName: 'x'.repeat(256) }],
      ['actions', 'POST', { title: 'x'.repeat(501) }],
      ['actions', 'POST', { title: 'ok', dueDate: 'never' }],
      ['session-prep', 'POST', { notes: LONG }],
      ['growth-quote', 'POST', { serviceId: 'website', message: LONG }],
    ] as const) {
      expect((await (await route(name))[method](req(method, body))).status, name).toBe(400);
    }
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it('saves only the plan fields it was sent', async () => {
    await (await route('me')).PATCH(req('PATCH', { directionSummary: ' Grow ' }));
    expect(h.subscription.updateMany.mock.calls[0][0].data).toEqual({
      directionSummary: 'Grow',
      horizontalSummary: undefined,
      sessionPrepNotes: undefined,
      monthlyActionsJson: undefined,
    });
  });

  it('accepts a bare web address and refuses a script link', async () => {
    const { PATCH } = await route('profile');
    expect((await PATCH(req('PATCH', { website: 'javascript:alert(1)' }))).status).toBe(400);
    expect((await PATCH(req('PATCH', { facebookUrl: 'facebook.com/me' }))).status).toBe(200);
    expect(h.profile.upsert.mock.calls[0][0].update.facebookUrl).toBe('https://facebook.com/me');
  });

  it('drops assessment answers to questions we never asked', async () => {
    h.assessment.create.mockResolvedValue({ id: 'a1', responsesJson: '{}' });
    await (
      await route('assessment')
    ).PATCH(req('PATCH', { responses: { owner_role: 'Owner', injected: 'x', typical_week: 7 } }));
    const saved = JSON.parse(h.assessment.create.mock.calls[0][0].data.responsesJson);
    expect(saved).toMatchObject({ owner_role: 'Owner', typical_week: '' });
    expect(saved).not.toHaveProperty('injected');
  });
});

describe('emails to the coach', () => {
  const prep = { notes: 'Quotes are not converting this month.' };

  it('stops a loop from flooding the coach', async () => {
    h.limited = { ok: false, remaining: 0, resetAt: Date.now() + 60_000 };
    const res = await (await route('session-prep')).POST(req('POST', prep));
    expect(res.status).toBe(429);
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ['refused', () => h.sendEmail.mockResolvedValue({ sent: false, reason: 'provider_error' })],
    ['thrown', () => h.sendEmail.mockRejectedValue(new Error('timeout'))],
  ])('never claims the coach was told when the email was %s', async (_name, fail) => {
    fail();
    const saved = await (await route('session-prep')).POST(req('POST', prep));
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ coachNotified: false });
  });

  it('tells the member when a quote request did not go out', async () => {
    const { COACHING_GROWTH_SERVICE_CATEGORIES } =
      await import('@/lib/coaching-portal/growth-services');
    const serviceId = COACHING_GROWTH_SERVICE_CATEGORIES[0].items[0].id;
    h.sendEmail.mockResolvedValue({ sent: false, reason: 'provider_error' });
    const { POST } = await route('growth-quote');
    expect((await POST(req('POST', { serviceId, message: 'Please quote this' }))).status).toBe(502);
  });

  it('hands onboarding over once, and records the coach email only when it was sent', async () => {
    const { submitCoachingOnboardingToCoach } = await import('./carsi-coaching-onboarding-submit');
    const claims = { sub: 'u1', email: 'member@example.test', full_name: 'Test Member' } as never;
    const statements = {
      problemStatement: 'We do not get enough calls.',
      goalStatement: 'Ten booked jobs every week.',
      extraNotes: '',
    };
    h.profile.findUnique.mockResolvedValue({
      completedAt: new Date(),
      onboardingSubmittedAt: null,
    });
    h.assessment.findFirst.mockResolvedValue({ id: 'a1', responsesJson: '{}' });

    // The other tab won the race.
    h.profile.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await submitCoachingOnboardingToCoach(claims, statements)).toMatchObject({
      ok: false,
      code: 'already_submitted',
    });
    expect(h.sendEmail).not.toHaveBeenCalled();

    // Saved, but the mail service is down: the member's submission still stands.
    h.profile.updateMany.mockReset().mockResolvedValue({ count: 1 });
    h.sendEmail.mockRejectedValue(new Error('timeout'));
    expect((await submitCoachingOnboardingToCoach(claims, statements)).ok).toBe(true);
    expect(h.profile.updateMany).toHaveBeenCalledTimes(1);

    h.sendEmail.mockResolvedValue({ sent: true });
    h.profile.updateMany.mockClear();
    await submitCoachingOnboardingToCoach(claims, statements);
    expect(h.profile.updateMany.mock.calls[1][0].data).toHaveProperty('onboardingEmailsSentAt');
  });
});
