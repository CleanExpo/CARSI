// @vitest-environment jsdom
/**
 * LB-D3 (UNI-4231): /courses/<slug>/payment-success said "Payment successful" after the
 * confirm call returned 401 and the paid-session lookup then failed. The heading and tick
 * now show only after the server has confirmed; every other outcome uses the shared neutral
 * wording. The guest password screen (pinned byte for byte by payment-success-survey.test.tsx)
 * is untouched. All network calls are mocked.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  search: '',
  confirm: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.search),
  useParams: () => ({ slug: 'moisture-meters-readings-and-dry-standards' }),
}));

vi.mock('@/lib/api/client', async () => {
  class ApiClientError extends Error {
    constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  }
  return { ApiClientError, apiClient: { post: nav.confirm } };
});

import { ApiClientError } from '@/lib/api/client';

import {
  PaymentSuccessClient,
  SESSION_LOOKUP_TIMEOUT_MS,
} from '../../../app/(public)/courses/[slug]/payment-success/PaymentSuccessClient';

const SLUG = 'moisture-meters-readings-and-dry-standards';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const UNPAID_CLAIM = /\b(not|never|haven'?t|hasn'?t|didn'?t)\s+(been\s+)?paid\b|\bunpaid\b|payment (failed|declined)/i;

let container: HTMLDivElement;
let root: Root | null = null;
let sessionLookup: () => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  nav.confirm.mockReset();
  nav.push.mockReset();
  nav.confirm.mockImplementation(async () => {
    throw new ApiClientError('unauthorised', 401);
  });
  sessionLookup = async () => jsonResponse({ detail: 'Invalid session' }, 400);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/lms/checkout/session')) return sessionLookup();
      return jsonResponse({}, 404);
    }),
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
});

async function render(search: string) {
  nav.search = search;
  await act(async () => {
    root = createRoot(container);
    root.render(createElement(PaymentSuccessClient, {}));
  });
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  return container.textContent ?? '';
}

describe('course payment-success after the confirm call is refused (401)', () => {
  it('no session: neutral wording and help, never "Payment successful"', async () => {
    const text = await render('');
    expect(text).not.toContain('Payment successful');
    expect(text).toContain('We cannot confirm a payment from this link');
    expect(text).toContain('support@carsi.com.au');
    expect(text).not.toMatch(UNPAID_CLAIM);
    expect(text).not.toContain('\u2713');
  });

  it('invalid session (lookup 400): neutral wording, never "Payment successful"', async () => {
    const text = await render('session_id=cs_test_bogus');
    expect(text).not.toContain('Payment successful');
    expect(text).toContain('We cannot confirm a payment from this link');
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('check unavailable (lookup 503): tells a buyer not to pay again, never says unpaid', async () => {
    sessionLookup = async () => jsonResponse({ detail: 'Stripe not configured' }, 503);
    const text = await render('session_id=cs_test_paid');
    expect(text).not.toContain('Payment successful');
    expect(text).toContain('We could not check your payment just now');
    expect(text).toMatch(/do not pay again/i);
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('check unavailable (network error): same neutral wording', async () => {
    sessionLookup = async () => {
      throw new TypeError('Failed to fetch');
    };
    const text = await render('session_id=cs_test_paid');
    expect(text).not.toContain('Payment successful');
    expect(text).toContain('We could not check your payment just now');
  });

  it('valid paid guest session: the guest setup screen still says "Payment successful"', async () => {
    sessionLookup = async () =>
      jsonResponse({ email: 'guest@example.test', guest_checkout: true, course_slug: SLUG });
    const text = await render('session_id=cs_test_paid');
    expect(text).toContain('Payment successful');
    expect(container.querySelector('#ps-password')).not.toBeNull();
  });

  it.each([
    ['another course', 'some-other-course'],
    ['a non-course purchase (no course on the session)', ''],
  ])('a paid session for %s does not open this course success screen', async (_name, courseSlug) => {
    sessionLookup = async () =>
      jsonResponse({ email: 'member@example.test', guest_checkout: false, course_slug: courseSlug });
    const text = await render('session_id=cs_test_other');
    expect(text).not.toContain('Payment successful');
    expect(container.querySelector('#ps-password')).toBeNull();
    expect(text).toContain('We cannot confirm a payment from this link');
  });

  it('a rate-limited lookup (429) is an unavailable check, not a wrong link', async () => {
    sessionLookup = async () => jsonResponse({ detail: 'Too many requests' }, 429);
    const text = await render('session_id=cs_test_paid');
    expect(text).toContain('We could not check your payment just now');
  });

  it('a checkout still clearing (409) reads as being processed', async () => {
    sessionLookup = async () => jsonResponse({ detail: 'Payment processing' }, 409);
    const text = await render('session_id=cs_test_paid');
    expect(text).toContain('Your payment is being processed');
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('a lookup that never answers times out to the unavailable notice', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_input: RequestInfo | URL, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () =>
                reject(new DOMException('aborted', 'AbortError')),
              );
            }),
        ),
      );
      await render('session_id=cs_test_slow');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SESSION_LOOKUP_TIMEOUT_MS + 100);
      });
      for (let i = 0; i < 4; i += 1) {
        await act(async () => {
          await Promise.resolve();
        });
      }
      expect(container.textContent).toContain('We could not check your payment just now');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a new session in the URL never keeps the previous session success screen', async () => {
    sessionLookup = async () =>
      jsonResponse({ email: 'guest@example.test', guest_checkout: true, course_slug: SLUG });
    await render('session_id=cs_test_paid');
    expect(container.querySelector('#ps-password')).not.toBeNull();
    sessionLookup = () => new Promise<Response>(() => {});
    nav.search = 'session_id=cs_test_bad';
    await act(async () => {
      root?.render(createElement(PaymentSuccessClient, {}));
    });
    expect(container.textContent).not.toContain('Payment successful');
    expect(container.querySelector('#ps-password')).toBeNull();
    expect(container.textContent).not.toContain('guest@example.test');
  });
});

describe('course payment-success when a signed-in learner is refused (403)', () => {
  it('never falls through to the guest "Payment successful" screen', async () => {
    nav.confirm.mockImplementation(async () => {
      throw new ApiClientError('Session email does not match account', 403);
    });
    sessionLookup = async () =>
      jsonResponse({ email: 'other@example.test', guest_checkout: true, course_slug: SLUG });
    const text = await render('session_id=cs_test_paid');
    expect(text).not.toContain('Payment successful');
    expect(container.querySelector('#ps-password')).toBeNull();
    expect(text).toContain('We cannot confirm a payment from this link');
  });
});

describe('course payment-success when the confirm call itself fails', () => {
  it('a server error is an unavailable check, not a confirmation', async () => {
    nav.confirm.mockImplementation(async () => {
      throw new ApiClientError('server error', 502);
    });
    const text = await render('session_id=cs_test_paid');
    expect(text).not.toContain('Payment successful');
    expect(text).toContain('We could not check your payment just now');
    expect(text).not.toMatch(UNPAID_CLAIM);
  });

  it('a confirmed enrolment says what the server proved ("You are enrolled") and moves on', async () => {
    nav.confirm.mockImplementation(async () => ({ learn_url: '/dashboard/learn/x' }));
    const text = await render('session_id=cs_test_paid');
    expect(text).toContain('You are enrolled');
    expect(nav.push).toHaveBeenCalledWith('/dashboard/learn/x');
  });

  it('a free enrolment (slug only, no session) is not described as a payment', async () => {
    nav.confirm.mockImplementation(async () => ({ learn_url: '/dashboard/learn/free' }));
    const text = await render('');
    expect(text).toContain('You are enrolled');
    expect(text).not.toContain('Payment successful');
  });
});

describe('a class the buyer already had in a Renewal Pack', () => {
  const confirmed = { ok: true, learn_url: '/dashboard/courses/x' };

  it('says so, and waits for the buyer instead of moving on', async () => {
    nav.confirm.mockResolvedValue({ ...confirmed, paid_twice: true });
    const text = await render('session_id=cs_test_twice');
    expect(text).toContain('you have paid for it twice');
    expect(text).toContain('support@carsi.com.au');
    expect(container.querySelector('a[href="/dashboard/courses/x"]')?.textContent).toBe('Open the class');
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('control: an ordinary purchase goes straight to the class', async () => {
    nav.confirm.mockResolvedValue(confirmed);
    expect(await render('session_id=cs_test_once')).not.toContain('twice');
    expect(nav.push).toHaveBeenCalledWith('/dashboard/courses/x');
  });
});
