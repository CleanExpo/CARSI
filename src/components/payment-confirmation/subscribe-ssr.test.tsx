// @vitest-environment node
/**
 * /subscribe/success is server rendered since UNI-4231. A confirmed buyer's welcome screen
 * must render on the server, where there is no `window` (the confetti once read
 * window.innerHeight during render, which would 500 for exactly the buyer who paid).
 * Stripe is mocked.
 */
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ getCheckoutSession: vi.fn() }));
vi.mock('@/lib/api/stripe', () => ({ getCheckoutSession: h.getCheckoutSession }));

import SubscribeSuccessPage from '../../../app/(public)/subscribe/success/page';

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_unit_only');
  h.getCheckoutSession.mockResolvedValue({
    id: 'cs_test_member',
    status: 'complete',
    payment_status: 'no_payment_required',
    mode: 'subscription',
    metadata: { source: 'carsi-pro-annual', plan: 'pro_annual' },
  });
});
afterEach(() => vi.unstubAllEnvs());

it('a confirmed membership renders on the server without touching window', async () => {
  expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
  const element = await SubscribeSuccessPage({
    searchParams: Promise.resolve({ session_id: 'cs_test_member' }),
  });
  const html = renderToString(element);
  expect(html).toContain('Your subscription is now active');
});
