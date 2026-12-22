/**
 * GET /api/lms/checkout/session feeds the course payment page. Before UNI-4231 every Stripe
 * error came back as 400 "Invalid session", so an outage read as a wrong link. Stripe is mocked.
 */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ retrieve: vi.fn() }));
vi.mock('@/lib/api/stripe', () => ({
  getStripeClient: () => ({ checkout: { sessions: { retrieve: h.retrieve } } }),
}));

import { GET } from '../../app/api/lms/checkout/session/route';

function call(sessionId: string, expect = '&course=c1') {
  return GET(
    new NextRequest(`https://carsi.test/api/lms/checkout/session?session_id=${sessionId}${expect}`),
  );
}

const C1 = { course_slug: 'c1' };

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_unit_only');
  h.retrieve.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe('checkout session lookup', () => {
  it('a paid session returns the email', async () => {
    h.retrieve.mockResolvedValue({ payment_status: 'paid', customer_email: 'Buyer@Example.test', metadata: C1 });
    const res = await call('cs_test_paid');
    expect(res.status).toBe(200);
    expect((await res.json()).email).toBe('buyer@example.test');
  });

  it('a session Stripe does not know is 400', async () => {
    h.retrieve.mockRejectedValue(Object.assign(new Error('No such checkout.session'), { code: 'resource_missing', statusCode: 404 }));
    expect((await call('cs_test_bogus')).status).toBe(400);
  });

  it('a Stripe outage is 503, not "Invalid session"', async () => {
    h.retrieve.mockRejectedValue(Object.assign(new Error('api error'), { type: 'StripeAPIError', statusCode: 500 }));
    const res = await call('cs_test_paid');
    expect(res.status).toBe(503);
    expect((await res.json()).detail).not.toBe('Invalid session');
  });

  it('a completed checkout whose money has not cleared is 409, not a wrong link', async () => {
    h.retrieve.mockResolvedValue({ status: 'complete', payment_status: 'unpaid', metadata: C1 });
    expect((await call('cs_test_becs')).status).toBe(409);
  });

  it('an open checkout is still 400', async () => {
    h.retrieve.mockResolvedValue({ status: 'open', payment_status: 'unpaid', metadata: C1 });
    expect((await call('cs_test_open')).status).toBe(400);
  });

  it('a network failure is 503', async () => {
    h.retrieve.mockRejectedValue(Object.assign(new Error('socket hang up'), { type: 'StripeConnectionError' }));
    expect((await call('cs_test_paid')).status).toBe(503);
  });

  // Round-2 review (UNI-4231): the lookup gave an email for ANY paid session, so each page
  // had to remember to check the product. The route now owns that rule: the caller names
  // the checkout it expects and a paid session for anything else proves nothing.
  describe('the session must belong to the checkout the caller names', () => {
    const paid = (metadata: Record<string, string>) =>
      h.retrieve.mockResolvedValue({ payment_status: 'paid', customer_email: 'm@example.test', metadata });

    it('no expected course: 400, no email', async () => {
      paid(C1);
      const res = await call('cs_test_paid', '');
      expect(res.status).toBe(400);
      expect((await res.json()).email).toBeUndefined();
    });

    it("another course's paid session: 400, no email", async () => {
      paid({ course_slug: 'other-course' });
      const res = await call('cs_test_paid', '&course=c1');
      expect(res.status).toBe(400);
      expect((await res.json()).email).toBeUndefined();
    });

    it('a membership or other product session (no course): 400', async () => {
      paid({ source: 'carsi-pro-annual' });
      expect((await call('cs_test_member', '&course=c1')).status).toBe(400);
    });

    it('team expected, self purchase: 400', async () => {
      paid({ course_slug: 'c1', purchase_mode: 'self' });
      expect((await call('cs_test_self', '&course=c1&purchase_mode=team')).status).toBe(400);
    });

    it('team expected, team purchase of that course: 200 with the email', async () => {
      paid({ course_slug: 'c1', purchase_mode: 'team', team_seat_count: '3' });
      const res = await call('cs_test_team', '&course=C1&purchase_mode=team');
      expect(res.status).toBe(200);
      expect((await res.json()).email).toBe('m@example.test');
    });

    it("another course's completed-but-unpaid session is 400, not 'processing'", async () => {
      h.retrieve.mockResolvedValue({ status: 'complete', payment_status: 'unpaid', metadata: { course_slug: 'x' } });
      expect((await call('cs_test_becs', '&course=c1')).status).toBe(400);
    });
  });
});
