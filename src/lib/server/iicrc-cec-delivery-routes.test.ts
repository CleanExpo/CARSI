import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** GP-912: each staff request does one thing, reaches the sender unchanged, and gets a true answer. */
const h = vi.hoisted(() => ({
  session: null as null | { email: string },
  answer: vi.fn(),
  retry: vi.fn(),
  manual: vi.fn(),
}));
vi.mock('@/lib/admin/admin-session', () => ({ getAdminSessionOrNull: async () => h.session }));
vi.mock('@/lib/server/iicrc-cec-attempt', () => ({ answerDelivery: h.answer }));
vi.mock('@/lib/server/iicrc-cec-submission', async () => ({
  IicrcSendRefused: class extends Error {
    constructor(
      code: string,
      readonly httpStatus: number,
      readonly detail: string
    ) {
      super(code);
    }
  },
  retryIicrcCecSubmission: h.retry,
  listIicrcCecSubmissionsForAdmin: vi.fn(),
  manualSendIicrcCecForEnrollment: h.manual,
}));
vi.mock('@/lib/server/sentry', () => ({ captureServerError: vi.fn() }));
vi.mock('@/lib/server/iicrc-renewal-communication', () => ({
  listRenewalSubmissionsForStudent: vi.fn(),
}));

const admin = await import('../../../app/api/admin/iicrc-cec-submissions/route');
const { IicrcSendRefused } = await import('./iicrc-cec-submission');

const SUB = '11111111-1111-4111-8111-111111111111';
const ENROLMENT = '22222222-2222-4222-8222-222222222222';
const LEARNER = '33333333-3333-4333-8333-333333333333';
const manual = { enrollmentId: ENROLMENT, studentId: LEARNER, iicrcMemberNumber: '12345' };

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/admin/iicrc-cec-submissions', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const post = async (body: unknown) => {
  const res = await admin.POST(request(body));
  return { http: res.status, ...(await res.json()) };
};

describe('staff requests about IICRC reports', () => {
  const nothingSent = () => {
    expect(h.retry).not.toHaveBeenCalled();
    expect(h.manual).not.toHaveBeenCalled();
  };
  beforeEach(() => {
    h.session = { email: 'staff@example.invalid' };
    h.answer.mockReset().mockResolvedValue('recorded');
    h.retry.mockReset().mockResolvedValue({ status: 'sent', submissionId: SUB });
    h.manual.mockReset().mockResolvedValue({ status: 'sent', submissionId: SUB });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('"it was sent" is recorded with the attempt and the person, and sends nothing', async () => {
    expect(await post({ answerFor: SUB, delivery: 'sent', attempt: 'a1' })).toMatchObject({
      http: 200,
      status: 'sent',
    });
    expect(h.answer).toHaveBeenCalledWith({
      submissionId: SUB,
      attempt: 'a1',
      answer: 'sent',
      adminEmail: 'staff@example.invalid',
    });
    nothingSent();
  });

  it('"it was not sent" is recorded first, then sent again as an ordinary retry', async () => {
    h.retry.mockImplementation(async () => {
      expect(h.answer).toHaveBeenCalledTimes(1);
      return { status: 'sent' };
    });
    expect(await post({ answerFor: SUB, delivery: 'not_sent', attempt: 'a1' })).toMatchObject({
      http: 200,
      ok: true,
    });
    expect(h.retry).toHaveBeenCalledWith(SUB, { initiatedByAdminEmail: 'staff@example.invalid' });
  });

  it.each([
    ['conflict', 409],
    ['not_found', 404],
  ])('an answer that is %s is refused, and sends nothing', async (result, http) => {
    h.answer.mockResolvedValue(result);
    expect((await post({ answerFor: SUB, delivery: 'not_sent', attempt: 'a1' })).http).toBe(http);
    nothingSent();
  });

  it.each([
    ['an answer that does not name the email', { answerFor: SUB, delivery: 'sent' }],
    ['an unknown answer', { answerFor: SUB, delivery: 'maybe', attempt: 'a1' }],
    ['an attempt with no answer', { answerFor: SUB, attempt: 'a1' }],
    ['an answer that is empty', { answerFor: SUB, delivery: '', attempt: '' }],
    ['an empty answer with a send', { ...manual, delivery: '' }],
    // What an older server would take for a retry.
    [
      'an answer named as a retry',
      { submissionId: SUB, delivery: 'sent', attempt: 'a1' },
    ],
    ['an answer and a send together', { ...manual, answerFor: SUB, delivery: 'sent', attempt: 'a' }],
    ['a retry and a send together', { ...manual, submissionId: SUB }],
    ['a member number with a retry', { submissionId: SUB, iicrcMemberNumber: '1' }],
    ['no learner', { ...manual, studentId: undefined }],
    ['a malformed id', { submissionId: 'nope' }],
    ['a malformed enrolment id', { ...manual, enrollmentId: 'nope' }],
    ['a number where text belongs', { ...manual, iicrcMemberNumber: 12345 }],
    ['nothing', {}],
    ['null', 'null'],
    ['broken JSON', '{'],
  ])('%s is refused, and changes nothing', async (_name, body) => {
    expect((await post(body)).http).toBe(400);
    expect(h.answer).not.toHaveBeenCalled();
    nothingSent();
  });

  it.each(['unconfirmed', 'failed', 'skipped'])('a send that ends %s is not ok', async (status) => {
    h.manual.mockResolvedValue({ status, detail: 'why' });
    h.retry.mockResolvedValue({ status, detail: 'why' });
    const want = { http: 200, ok: false, status, detail: 'why' };
    expect(await post(manual)).toMatchObject(want);
    expect(await post({ submissionId: SUB })).toMatchObject(want);
  });

  it('a refusal reaches the page in words', async () => {
    h.manual.mockRejectedValue(new IicrcSendRefused('CODE', 409, 'The number has changed.'));
    expect(await post(manual)).toMatchObject({ http: 409, detail: 'The number has changed.' });
  });

  it('an unexpected failure gives nothing internal away', async () => {
    h.manual.mockRejectedValue(new Error('relation "secret" does not exist'));
    const got = await post(manual);
    expect(got.http).toBe(500);
    expect(JSON.stringify(got)).not.toContain('secret');
  });

  it('an answer that cannot be saved says so in words, and sends nothing', async () => {
    h.answer.mockRejectedValue(new Error('relation "secret" does not exist'));
    const got = await post({ answerFor: SUB, delivery: 'not_sent', attempt: 'a1' });
    expect(got).toMatchObject({ http: 500, detail: expect.stringContaining('Refresh the page') });
    expect(JSON.stringify(got)).not.toContain('secret');
    nothingSent();
  });

  it('a page from before this release can still send', async () => {
    const { iicrcMemberNumber, ...rest } = manual;
    expect((await post({ ...rest, iicrc_member_number: iicrcMemberNumber })).ok).toBe(true);
    expect(h.manual).toHaveBeenCalledWith(expect.objectContaining({ iicrcMemberNumber }));
  });

  it('only a send that has started and is still running is reported as in progress', async () => {
    vi.useFakeTimers();
    let finish = (_: unknown) => {};
    h.manual.mockReturnValue(new Promise((r) => (finish = r)));
    const reply = post(manual);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(h.manual).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await reply).toMatchObject({ http: 202, status: 'processing' });
    // Its ending is still handled after the reply.
    finish(Promise.reject(new Error('late')));
    await vi.advanceTimersByTimeAsync(0);
    expect(console.error).toHaveBeenCalled();
  });

  it('nobody else can send or answer', async () => {
    h.session = null;
    expect((await post({ answerFor: SUB, delivery: 'sent', attempt: 'a1' })).http).toBe(401);
    expect((await post(manual)).http).toBe(401);
    expect(h.answer).not.toHaveBeenCalled();
    nothingSent();
  });
});
