// @vitest-environment jsdom
/**
 * The team dashboard's post-checkout setup screen said "Payment received" to anyone signed
 * out with a session_id in the URL (UNI-4231 discovery sweep, same kind as LB-D2). It now
 * says so only after the paid-session lookup returns this checkout's email. Network mocked.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ search: 'session_id=cs_test_team&from_purchase=1&seats=3' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(h.search),
  usePathname: () => '/dashboard/team',
}));
vi.mock('@/components/auth/auth-provider', () => ({ useAuth: () => ({ user: null }) }));

import TeamPage from '../../../app/(dashboard)/dashboard/team/page';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root | null = null;
let lookup: () => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).startsWith('/api/lms/checkout/session') ? lookup() : jsonResponse({}, 404),
    ),
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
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

it('an unverified session_id does not say "Payment received"', async () => {
  lookup = async () => jsonResponse({ detail: 'Invalid session' }, 400);
  const text = await render();
  expect(text).toContain('Your team is ready');
  expect(text).not.toContain('Payment received');
  expect(text).toMatch(/do not pay again/i);
});

it('a paid session confirmed by the lookup says "Payment received"', async () => {
  lookup = async () => jsonResponse({ email: 'owner@example.test', course_slug: 'x', purchase_mode: 'team' });
  const text = await render();
  expect(text).toContain('Payment received for 3 seats');
});
