// @vitest-environment jsdom
/**
 * The team dashboard's post-checkout setup screen said "Payment received" to anyone signed
 * out with a session_id in the URL (UNI-4231 discovery sweep, same kind as LB-D2). Round-2
 * review then showed it still said so for ANY paid session (a membership or single-course
 * receipt). The page's lookup is wired here to the real /api/lms/checkout/session route with
 * Stripe mocked, so the test exercises the rule where it lives: the route only returns an
 * email for a paid team checkout of the course named on the URL.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  search: 'session_id=cs_test_team&from_purchase=1&course=c1&seats=3',
  retrieve: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(h.search),
  usePathname: () => '/dashboard/team',
}));
vi.mock('@/components/auth/auth-provider', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/api/stripe', () => ({
  getStripeClient: () => ({ checkout: { sessions: { retrieve: h.retrieve } } }),
}));

import { GET } from '../../../app/api/lms/checkout/session/route';
import TeamPage from '../../../app/(dashboard)/dashboard/team/page';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root | null = null;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function paid(metadata: Record<string, string>) {
  h.retrieve.mockResolvedValue({ payment_status: 'paid', customer_email: 'owner@example.test', metadata });
}

beforeEach(() => {
  h.search = 'session_id=cs_test_team&from_purchase=1&course=c1&seats=3';
  h.retrieve.mockReset();
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_unit_only');
  container = document.createElement('div');
  document.body.appendChild(container);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/lms/checkout/session')) {
        return GET(new NextRequest(`https://carsi.test${url}`));
      }
      return jsonResponse({}, 404);
    }),
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function render() {
  await act(async () => {
    root = createRoot(container);
    root.render(createElement(TeamPage));
  });
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  return container.textContent ?? '';
}

function expectNeutral(text: string) {
  expect(text).toContain('Your team is ready');
  expect(text).not.toContain('Payment received');
  expect(text).toMatch(/do not pay again/i);
}

it('an unknown session_id does not say "Payment received"', async () => {
  h.retrieve.mockRejectedValue(Object.assign(new Error('No such checkout.session'), { code: 'resource_missing' }));
  expectNeutral(await render());
});

it('a paid team checkout of the course on the URL says "Payment received"', async () => {
  paid({ course_slug: 'c1', purchase_mode: 'team', team_seat_count: '3' });
  const text = await render();
  expect(text).toContain('Payment received for 3 seats');
  expect(text).toContain('owner@example.test');
});

it('a paid single-learner purchase does not say "Payment received" (round-2 P1)', async () => {
  paid({ course_slug: 'c1', purchase_mode: 'self' });
  expectNeutral(await render());
});

it('a paid membership session does not say "Payment received"', async () => {
  paid({ source: 'carsi-pro-annual' });
  expectNeutral(await render());
});

it('a paid team checkout of another course does not say "Payment received"', async () => {
  paid({ course_slug: 'other-course', purchase_mode: 'team' });
  expectNeutral(await render());
});

it('a URL with no course named does not say "Payment received"', async () => {
  h.search = 'session_id=cs_test_team&from_purchase=1&seats=3';
  paid({ course_slug: 'c1', purchase_mode: 'team' });
  expectNeutral(await render());
});
