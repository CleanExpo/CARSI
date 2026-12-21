// @vitest-environment jsdom
/**
 * LB-D2 (UNI-4231): the subscription, Owner Circle, CCW roadshow and CCW training thank-you
 * pages said "payment received" or "you are booked" to anyone who opened the address. Each
 * page now shows confirmation only after the server has checked the Checkout Session with
 * Stripe, and neutral wording with a way to get help otherwise.
 *
 * Stripe and every fulfilment side effect are mocked; no test here talks to Stripe or sends mail.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  getCheckoutSession: vi.fn(),
  search: new URLSearchParams(),
}));

vi.mock('@/lib/api/stripe', () => ({
  getCheckoutSession: h.getCheckoutSession,
  getStripeClient: () => {
    throw new Error('tests must not build a real Stripe client');
  },
}));
vi.mock('@/lib/server/business-coaching-fulfillment', () => ({
  processBusinessCoachingCheckoutCompleted: vi.fn(async () => ({ fulfilled: false })),
  isBusinessCoachingCheckoutSession: (s: { metadata?: Record<string, string> }) =>
    s.metadata?.source === 'carsi-business-coaching',
}));
vi.mock('@/lib/server/carsi-coaching-monthly-fulfillment', () => ({
  processCarsiCoachingMonthlyCheckoutCompleted: vi.fn(async () => ({ fulfilled: false })),
  isCarsiCoachingMonthlyCheckoutSession: (s: { metadata?: Record<string, string> }) =>
    s.metadata?.source === 'carsi-coaching-monthly',
}));
vi.mock('@/lib/server/ccw-roadshow-booking-email', () => ({
  processCcwRoadshowBookingConfirmation: vi.fn(async () => undefined),
}));
// The page before this fix was a client component reading the query string itself.
vi.mock('next/navigation', () => ({
  useSearchParams: () => h.search,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

import { BUSINESS_COACHING_CHECKOUT_SOURCE } from '@/lib/server/business-coaching-checkout';
import { CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE } from '@/lib/server/carsi-coaching-monthly-checkout';

import CcwTrainingSuccessPage from '../../../app/(public)/ccw-training/success/page';
import CcwRoadshowSuccessPage from '../../../app/(public)/events/ccw-roadshow/success/page';
import OwnerCircleSuccessPage from '../../../app/(public)/programs/owner-circle/success/page';
import SubscribeSuccessPage from '../../../app/(public)/subscribe/success/page';

type Params = Record<string, string | string[]>;
type Page = (props: { searchParams: Promise<Params> }) => Promise<ReactElement> | ReactElement;

const UNPAID_CLAIM = /\b(not|never|haven'?t|hasn'?t|didn'?t)\s+(been\s+)?paid\b|\bunpaid\b|payment (failed|declined)/i;

async function pageText(page: Page, params: Params): Promise<string> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : [value]) search.append(key, v);
  }
  h.search = search;
  const element = await (page as Page)({ searchParams: Promise.resolve(params) });
  const html = renderToStaticMarkup(element);
  const div = document.createElement('div');
  div.innerHTML = html;
  return (div.textContent ?? '').replace(/\s+/g, ' ');
}

function stripeError(fields: Record<string, unknown>) {
  return Object.assign(new Error('stripe error'), fields);
}

const PAGES: Array<{
  name: string;
  page: Page;
  confirmation: RegExp;
  paidSession: Record<string, unknown>;
  /** A paid subscription checkout for a DIFFERENT product. */
  otherSubscriptionSource: string;
}> = [
  {
    name: '/subscribe/success',
    page: SubscribeSuccessPage as unknown as Page,
    confirmation: /subscription is now active/i,
    // The real yearly checkout: a 7-day trial, so Stripe reports no_payment_required.
    paidSession: {
      status: 'complete',
      payment_status: 'no_payment_required',
      mode: 'subscription',
      metadata: { source: 'carsi-pro-annual', plan: 'pro_annual' },
    },
    otherSubscriptionSource: 'carsi-coaching-monthly',
  },
  {
    name: '/programs/owner-circle/success',
    page: OwnerCircleSuccessPage as unknown as Page,
    confirmation: /payment received/i,
    paidSession: {
      status: 'complete',
      payment_status: 'paid',
      mode: 'payment',
      metadata: { source: 'carsi-business-coaching' },
    },
    otherSubscriptionSource: 'carsi-coaching-monthly',
  },
  {
    name: '/events/ccw-roadshow/success',
    page: CcwRoadshowSuccessPage as unknown as Page,
    confirmation: /you are booked|payment has been sent/i,
    paidSession: {
      status: 'complete',
      payment_status: 'paid',
      mode: 'payment',
      metadata: { ticket_package: 'standard', event_city: 'Brisbane' },
    },
    otherSubscriptionSource: 'carsi-pro-annual',
  },
  {
    name: '/ccw-training/success',
    page: CcwTrainingSuccessPage as unknown as Page,
    confirmation: /payment succeeded/i,
    paidSession: {
      status: 'complete',
      payment_status: 'paid',
      mode: 'subscription',
      metadata: { source: 'carsi-coaching-monthly' },
    },
    otherSubscriptionSource: 'carsi-pro-annual',
  },
];

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_unit_only');
  h.getCheckoutSession.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it('the mocked product checks use the real checkout source constants', () => {
  expect(BUSINESS_COACHING_CHECKOUT_SOURCE).toBe('carsi-business-coaching');
  expect(CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE).toBe('carsi-coaching-monthly');
});

describe.each(PAGES)('$name', ({ page, confirmation, paidSession, otherSubscriptionSource }) => {
  it('a paid subscription for a different product does not confirm this page', async () => {
    h.getCheckoutSession.mockResolvedValue({
      id: 'cs_test_other_sub',
      status: 'complete',
      payment_status: 'paid',
      mode: 'subscription',
      metadata: { source: otherSubscriptionSource },
    });
    const text = await pageText(page, { session_id: 'cs_test_other_sub' });
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We cannot confirm a payment from this link');
  });

  it('a repeated session_id renders the neutral page instead of crashing', async () => {
    h.getCheckoutSession.mockResolvedValue({ id: 'cs_test_paid', ...paidSession });
    const text = await pageText(page, { session_id: ['cs_test_paid', 'cs_test_paid'] });
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We cannot confirm a payment from this link');
  });

  it('no session: neutral wording and a way to get help, no confirmation', async () => {
    const text = await pageText(page, {});
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We cannot confirm a payment from this link');
    expect(text).toContain('support@carsi.com.au');
    expect(text).not.toMatch(UNPAID_CLAIM);
    expect(h.getCheckoutSession).not.toHaveBeenCalled();
  });

  it('invalid session: neutral wording, no confirmation', async () => {
    h.getCheckoutSession.mockRejectedValue(stripeError({ code: 'resource_missing', statusCode: 404 }));
    const text = await pageText(page, { session_id: 'cs_test_bogus' });
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We cannot confirm a payment from this link');
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('valid paid session: confirmation shows', async () => {
    h.getCheckoutSession.mockResolvedValue({ id: 'cs_test_paid', ...paidSession });
    const text = await pageText(page, { session_id: 'cs_test_paid' });
    expect(text).toMatch(confirmation);
    expect(text).not.toContain('We cannot confirm a payment from this link');
  });

  it('check unavailable: never says unpaid, tells a buyer not to pay again', async () => {
    h.getCheckoutSession.mockRejectedValue(stripeError({ type: 'StripeAPIError', statusCode: 503 }));
    const text = await pageText(page, { session_id: 'cs_test_paid' });
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We could not check your payment just now');
    expect(text).toMatch(/do not pay again/i);
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('a paid session for a different product does not confirm this page', async () => {
    h.getCheckoutSession.mockResolvedValue({
      id: 'cs_test_other',
      status: 'complete',
      payment_status: 'paid',
      mode: 'payment',
      metadata: { source: 'some-other-product' },
    });
    // For /subscribe/success any subscription checkout may land there; a one-off payment must not.
    const text = await pageText(page, { session_id: 'cs_test_other' });
    expect(text).not.toMatch(confirmation);
    expect(text).toContain('We cannot confirm a payment from this link');
  });
});

describe('/events/ccw-roadshow/success free registrations (no Stripe) are unchanged', () => {
  it('a free entry token still shows the token and its confirmation', async () => {
    const text = await pageText(CcwRoadshowSuccessPage as unknown as Page, {
      token: 'CCW-TEST-1',
      status: 'confirmed',
      seats: '1',
    });
    expect(text).toContain('Free Entry Confirmed');
    expect(text).toContain('CCW-TEST-1');
    expect(h.getCheckoutSession).not.toHaveBeenCalled();
  });

  it('a waitlisted token still shows the waitlist view', async () => {
    const text = await pageText(CcwRoadshowSuccessPage as unknown as Page, {
      token: 'CCW-TEST-2',
      status: 'waitlisted',
    });
    expect(text).toContain("You're on the waitlist");
  });
});
