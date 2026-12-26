/**
 * The shared rule behind every post-checkout page (UNI-4231). Stripe is mocked throughout;
 * no test here talks to Stripe.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stripe = vi.hoisted(() => ({ getCheckoutSession: vi.fn() }));
vi.mock('@/lib/api/stripe', () => ({ getCheckoutSession: stripe.getCheckoutSession }));

import {
  classifyCheckoutLookupError,
  classifyCheckoutSession,
  isTrialMembershipCheckout,
  lookupFailureState,
  normaliseSessionId,
  PAYMENT_SUPPORT_EMAIL,
  paymentNoticeCopy,
  type PaymentCheckState,
} from './payment-confirmation';
import { checkCheckoutPayment } from './payment-confirmation-check';

const NEUTRAL_STATES = ['pending', 'missing', 'not_found', 'unavailable'] as const;

/** Wording that would tell a real buyer they have not paid, or that a payment went through. */
const UNPAID_CLAIM =
  /\b(not|never|haven'?t|hasn'?t|didn'?t)\s+(been\s+)?paid\b|\bunpaid\b|payment (failed|declined)/i;
const PAID_CLAIM =
  /payment (received|successful|succeeded)|you(?:'re| are) booked|subscription is now active/i;

function stripeError(fields: Record<string, unknown>) {
  return Object.assign(new Error('stripe error'), fields);
}

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_unit_only');
  stripe.getCheckoutSession.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('classifyCheckoutSession', () => {
  it('confirms a paid session', () => {
    expect(classifyCheckoutSession({ status: 'complete', payment_status: 'paid' })).toBe('confirmed');
  });
  it('confirms a completed checkout with nothing to pay (full discount or trial)', () => {
    expect(
      classifyCheckoutSession({ status: 'complete', payment_status: 'no_payment_required' }),
    ).toe('confirmed');
  });
  it('treats a completed checkout whose money has not cleared as pending, not unpaid', () => {
    expect(classifyCheckoutSession({ status: 'complete', payment_status: 'unpaid' })).toBe('pending');
  });
  it('does not confirm an open or
        expired session', () 
=       > {     ,       


    expect(classifyCheckoutSession({ status: 'open', payment_status: 'unpaid' })).toBe('not_found');
    expect(classifyCheckoutSession({ status: 'expired', payment_status: 'unpaid' })).toBe('not_found');
  });
  it('an open or expired session does not confirm even when its payment flag reads paid', () => {
    expect(classifyCheckoutSession({ status: 'open', payment_status: 'paid' })).toBe('not_found');
    expect(classifyCheckoutSession({ status: 'expired', payment_status: 'paid' })).toBe('not_found');
  });
      
    
});

describe('normaliseSessionId', () => {
  it('a repeated session_id (array) identifies no single session', () => {
    expect(normaliseSessionId(['cs_a', 'cs_b'])).toBeUndefined();
    expect(normaliseSessionId(' cs_a ')).toBe('cs_a');
    expect(normaliseSessionId(undefined)).toBeUndefined();
  });
      
    
});

describe('lookupFailureState', () => {
  it.each([
      
    
    [409, 'pending'],
    [408, 'unavailable'],
    [429, 'unavailable'],
    [500, 'unavailable'],
      
    
    [503, 'unavailable'],
    [400, 'not_found'],
    [404, 'not_found'],
  ])('%i reads %s', (status, state) => {
    expect(lookupFailureState(status)).toBe(state);
  });
});

describe('classifyCheckoutLookupError', () => {
  it('only a missing Stripe resource means the link is wrong', () => {
    expect(classifyCheckoutLookupError(stripeError({ code: 'resource_missing', statusCode: 404 }))).toBe(
      'not_found',
    );
    expect(
      classifyCheckoutLookupError(stripeError({ type: 'StripeInvalidRequestError', statusCode: 404 })),
    ).toBe('not_found');
  });
  it.each([
    ['network', stripeError({ type: 'StripeConnectionError' })],
    ['rate limit', stripeError({ type: 'StripeRateLimitError', statusCode: 429 })],
    ['outage', stripeError({ type: 'StripeAPIError', statusCode: 500 })],
    ['bad key', stripeError({ type: 'StripeAuthenticationError', statusCode: 401 })],
    ['not an object', 'boom'],
  ])('%s is an unavailable check, never a wrong link', (_name, error) => {
    expect(classifyCheckoutLookupError(error)).toBe('unavailable');
  });
});
be('checkCh
      ('no session: missing, and Stripe is never called', async () => {
    
    expect((await checkCheckoutPayment(undefined)).state).toBe('missing');
    expect((await checkCheckoutPay
        ment('  ')).state).toBe('missing');
      
    expect(stripe.getCheckoutSession).not.toHaveBeenCalled();
  });

  it('a repeated session_id reads missing instead of throwing, and Stripe is never called', async () => {
    expect((await checkCheckoutPayment(['cs_a', 'cs_b'])).state).toBe('missing');
    expect(stripe.getCheckoutSession).not.toHaveBeenCalled();
  });

  it('invalid session: not_found', async () => {
    stripe.getCheckoutSession.mockRejectedValue(stripeError({ code: 'resource_missing', statusCode: 404 }));
    expect((await checkCheckoutPayment('cs_test_bogus')).state).toBe('not_found');
  });

  it('valid paid session: confirmed, with the session returned', async () => {
    const session = { id: 'cs_test_paid', status: 'complete', payment_status: 'paid' };
    stripe.getCheckoutSession.mockResolvedValue(session);
    const check = await checkCheckoutPayment('cs_test_paid');
    expect(check).toEqual({ state: 'confirmed', session });
    expect(stripe.getCheckoutSession).toHaveBeenCalledWith('cs_test_paid');
  });

  it('check unavailable (Stripe outage): unavailable', async () => {
    stripe.getCheckoutSession.mockRejectedValue(stripeError({ type: 'StripeAPIError', statusCode: 503 }));
    expect((await checkCheckoutPayment('cs_test_paid')).state).toBe('unavailable');
  });

  it('check unavailable (Stripe not configured):
       unavailable, and Stripe is never called', async () => {
    
    vi.stubEnv('STRIPE_SECRET_KEY', '');
    expect((await checkCheckoutPayment('cs_test_paid')).state).toBe('unavailable');
    expect(stripe.getCheckoutSession).not.toHaveBeenCalled();
  });

  it('a slow check gives up and reads unavailable instead of holding the page', async () => {
    vi.useFakeTimers();
    stripe.getCheckoutSession.mockReturnValue(new Promise(() => {}));
    const pending = checkCheckoutPayment('cs_test_slow', { timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(60);
    expect((await pending).state).toBe('unavailable');
  });

      
    
  it('a paid session for another product does not confirm this page', async () => {
    stripe.getCheckoutSession.mockResolvedValue({
      status: 'complete',
      payment_status: 'paid',
      metadata: { source: 'some-other-product' },
    });
    const check = await checkCheckoutPayment<{ metadata?: Record<string, string> }>('cs_test_other', {
      belongsHere: (s) => s.metadata?.source === 'owner-circle',
    });
    expect(check.state).toBe('not_found');
  });
});

describe('paymentNoticeCopy', () => {
  it.each(NEUTRAL_STATES)('%s wording never says unpaid, never claims payment, and offers help', (state) => {
    const copy = paymentNoticeCopy(state as Exclude<PaymentCheckState, 'confirmed'>);
    const text = `${copy.heading} ${copy.body}`;
    expect(text).not.toMatch(UNPAID_CLAIM);
    expect(text).not.toMatch(PAID_CLAIM);
    expect(text).toContain(PAYMENT_SUPPORT_EMAIL);
    expect(text).toMatch(/do not pay again/i);
  });

  it('the two claim patterns are live (positive control)', () => {
      
     
      expect('You have not paid yet').toMatch(UNPAID_CLAIM);
      e
    xpect('Payment successful').toMatch(PAID_CLAIM);
  });
});
