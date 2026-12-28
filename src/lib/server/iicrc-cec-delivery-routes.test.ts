import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** GP-912: what staff say about an unclear email reaches the sender unchanged, and only from staff. */
const h = vi.hoisted(() => ({
  session: null as null | { email: string },
  confirmSent: vi.fn(),
  retry: vi.fn(),
}));
vi.mock('@/lib/admin/admin-session', () => ({ getAdminSessionOrNull: async () => h.session }));
vi.mock('@/lib/server/iicrc-cec-submission', () => ({
  confirmIicrcCecSubmissionSent: h.confirmSent,
  retryIicrcCecSubmission: h.retry,
  listIicrcCecSubmissionsForAdmin: vi.fn(),
  manualSendIicrcCecForEnrollment: vi.fn(),
}));
vi.mock('@/lib/server/iicrc-renewal-communication', () => ({
  listRenewalSubmissionsForStudent: vi.fn(),
}));

const admin = await import('../../../app/api/admin/iicrc-cec-submissions/route');
const worker = await import('../../../app/api/admin/iicrc-cec-submissions/process/route');

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/api/admin/iicrc-cec-submissions', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

describe('admin answers about an unclear IICRC email', () => {
  const background = vi.fn();
  beforeEach(() => {
    h.session = { email: 'staff@example.invalid' };
    h.confirmSent.mockReset().mockResolvedValue(true);
    h.retry.mockReset().mockResolvedValue({ status: 'sent' });
    vi.stubEnv('CRON_SECRET', 'test-only');
    vi.stubGlobal('fetch', background.mockReset().mockResolvedValue(new Response('{}')));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const passedOn = () => JSON.parse(background.mock.calls[0][1].body);

  it('"it was sent" is recorded with the name of the person, and sends nothing', async () => {
    const res = await admin.POST(request({ submissionId: 's', delivery: 'sent' }));
    expect([res.status, (await res.json()).status]).toEqual([200, 'sent']);
    expect(h.confirmSent).toHaveBeenCalledWith('s', 'staff@example.invalid');
    expect(background).not.toHaveBeenCalled();
  });

  it('"it was sent" with nothing to confirm is refused, and sends nothing', async () => {
    h.confirmSent.mockResolvedValue(false);
    expect((await admin.POST(request({ submissionId: 's', delivery: 'sent' }))).status).toBe(409);
    expect(background).not.toHaveBeenCalled();
  });

  it.each([
    ['not_sent', true],
    [undefined, false],
    ['anything else', false],
  ])('delivery %s passes confirmedNotSent %s to the sender', async (delivery, confirmedNotSent) => {
    expect((await admin.POST(request({ submissionId: 's', delivery }))).status).toBe(202);
    expect(passedOn()).toMatchObject({ submissionId: 's', confirmedNotSent });

    const headers = { authorization: 'Bearer test-only' };
    expect((await worker.POST(request(passedOn(), headers))).status).toBe(200);
    expect(h.retry).toHaveBeenCalledWith('s', {
      initiatedByAdminEmail: 'staff@example.invalid',
      confirmedNotSent,
    });
  });

  it('only true counts as confirmed', async () => {
    const headers = { authorization: 'Bearer test-only' };
    await worker.POST(request({ submissionId: 's', confirmedNotSent: 'false' }, headers));
    expect(h.retry.mock.calls[0][1].confirmedNotSent).toBe(false);
  });

  it('nobody else can answer', async () => {
    h.session = null;
    expect((await admin.POST(request({ submissionId: 's', delivery: 'sent' }))).status).toBe(401);
    expect((await worker.POST(request({ submissionId: 's' }))).status).toBe(401);
    expect(h.confirmSent).not.toHaveBeenCalled();
    expect(h.retry).not.toHaveBeenCalled();
  });
});
