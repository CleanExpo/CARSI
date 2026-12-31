import { beforeEach, describe, expect, it, vi } from 'vitest';

/** GP-912: callers pass on "may have gone" instead of calling it a failure that is safe to repeat. */
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/email', () => ({ sendEmail, isEmailConfigured: () => true }));
const updateDraft = vi.hoisted(() => vi.fn());
const updateSignIn = vi.hoisted(() => vi.fn());
const updateSession = vi.hoisted(() => vi.fn());
const capture = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/sentry', () => ({ captureServerError: capture }));
vi.mock('@/lib/api/stripe', () => ({
  getStripeClient: () => ({ checkout: { sessions: { update: updateSession } } }),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    ccwRoadshowSignIn: {
      findMany: async () => [
        {
          id: 's1',
          email: 'q@example.invalid',
          fullName: 'Q',
          day1CheckedInAt: new Date(),
          day2CheckedInAt: new Date(),
          studentId: 'l1',
          enrollmentId: 'e1',
          provisionStatus: 'provisioned',
          emailOptIn: true,
          offerEmailSentAt: null,
        },
      ],
      update: updateSignIn,
    },
    contactReplyDraft: {
      findUnique: async () => ({
        id: 'd1',
        status: 'pending_approval',
        replyBody: 'Hello',
        recipientEmail: 'q@example.invalid',
        submissionId: null,
      }),
      update: updateDraft,
    },
    lmsUser: {
      findMany: async () =>
        ['a', 'b', 'c'].map((n) => ({
          id: `6011d465-1981-487b-84e3-a53b10a2bd0${'abc'.indexOf(n)}`,
          email: `${n}@example.invalid`,
          fullName: n,
          emailOptOut: false,
        })),
    },
  },
}));
vi.mock('@/lib/auth/session-jwt', async (original) => ({
  ...(await original<object>()),
  signEmailUnsubscribeToken: async () => 'token',
}));

const UNCLEAR = { sent: false, reason: 'provider_error', mayHaveBeenSent: true };
const REFUSED = { sent: false, reason: 'provider_error' };
const { sendAdminMarketingEmails } = await import('./admin-marketing-email');
const { dispatchContactReplyDraft } = await import('./contact-reply-dispatch');
const { processCcwRoadshowBookingConfirmation } = await import('./ccw-roadshow-booking-email');
const { ccwRoadshowEvents, ccwRoadshowTicketPackages } =
  await import('@/lib/marketing/ccw-roadshow');
const { createAccountabilityMailer } = await import('./carsi-coaching-accountability-emails');

describe('callers of sendEmail when there is no clear answer', () => {
  beforeEach(() => {
    for (const mock of [sendEmail, updateDraft, updateSignIn, updateSession, capture]) mock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('a marketing send names who may have it, apart from who certainly does not', async () => {
    sendEmail
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce(UNCLEAR)
      .mockResolvedValueOnce(REFUSED);
    const result = await sendAdminMarketingEmails({
      userIds: ['0', '1', '2'].map((n) => `6011d465-1981-487b-84e3-a53b10a2bd0${n}`),
      subject: 's',
      body: 'b',
    });
    expect(result).toMatchObject({
      sent: 1,
      failed: 1,
      errors: ['c@example.invalid'],
      unclear: ['b@example.invalid'],
    });
  });

  it('a contact reply that may have gone is taken off automatic sending', async () => {
    sendEmail.mockResolvedValue(UNCLEAR);
    const input = {
      draftId: 'd1',
      appOrigin: 'https://carsi.invalid',
      approvedBy: 'auto:sla-2h',
      sentVia: 'auto' as const,
    };
    expect(await dispatchContactReplyDraft(input)).toEqual({
      ok: false,
      reason: 'may_have_been_sent',
    });
    expect(updateDraft).toHaveBeenCalledWith({
      where: { id: 'd1' },
      data: { autoSendEligible: false },
    });
  });

  it.each([
    [UNCLEAR, 1, /may or may not have arrived/],
    [REFUSED, 0, /provider_error/],
  ])('an offer pack ending %j is marked as handled %i times, and reported', async (end, n, why) => {
    sendEmail.mockResolvedValue(end);
    const { runCcwOfferPackBatch } = await import('./ccw-attendance/offer-pack');
    const result = await runCcwOfferPackBatch(ccwRoadshowEvents[0].slug, {
      appOrigin: 'https://carsi.invalid',
    });
    expect(result).toMatchObject({ eligible: 1, sent: 0 });
    expect(result.failures).toEqual([
      expect.objectContaining({ email: 'q@example.invalid', reason: expect.stringMatching(why) }),
    ]);
    expect(updateSignIn).toHaveBeenCalledTimes(n);
  });

  it.each([
    [UNCLEAR, 1, 'delivery_unconfirmed'],
    [REFUSED, 0, undefined],
  ])('a paid booking confirmation ending %j is marked as handled %i times', async (end, n, skipped) => {
    sendEmail.mockResolvedValue(end);
    const session = {
      id: 'cs_test',
      payment_status: 'paid',
      customer_email: 'q@example.invalid',
      amount_total: 1000,
      created: 1,
      currency: 'aud',
      metadata: {
        source: 'carsi-ccw-roadshow',
        event_slug: ccwRoadshowEvents[0].slug,
        ticket_package: ccwRoadshowTicketPackages[0].id,
      },
    } as never;
    const result = await processCcwRoadshowBookingConfirmation(session, {
      appOrigin: 'https://carsi.invalid',
    });
    expect(result.skipped).toBe(skipped);
    expect(updateSession).toHaveBeenCalledTimes(n);
    expect(capture).toHaveBeenCalledTimes(n);
  });

  it.each([
    [UNCLEAR, true],
    [REFUSED, false],
  ])('a coaching message ending %j is marked as sent: %s', async (ending, marked) => {
    sendEmail.mockResolvedValue(ending);
    const mailer = createAccountabilityMailer({
      appOrigin: 'https://carsi.invalid',
      coachRecipients: ['coach@example.invalid'],
    });
    const member = { email: 'm@example.invalid', firstName: 'M', label: 'M' } as never;
    expect(await mailer.sendMemberNudges(member, [])).toBe(marked);
    expect(await mailer.sendCoachAlerts(member, [])).toBe(marked);
  });
});
