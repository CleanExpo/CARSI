// @vitest-environment jsdom
/**
 * V6 — membership_checkout_started fires exactly once per real membership checkout, at the shared
 * boundary (`createMembershipCheckout`), whichever way the buyer arrives. CI-runnable: the
 * components are rendered directly, so nothing depends on SUBSCRIPTIONS_ENABLED.
 *
 * The real analytics path runs (trackFunnelEvent → ga4-client → window.gtag); only the network
 * call is stubbed. gtag is a recorder installed before rendering.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  register: vi.fn(async () => ({})),
  params: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => mocks.params }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/api/auth', () => ({ authApi: { register: mocks.register } }));
vi.mock('@/lib/api/client', async (orig) => ({
  ...(await orig<typeof import('@/lib/api/client')>()),
  apiClient: { post: mocks.post },
}));

import { RegisterForm } from '@/components/auth/register-form';
import { CONSENT_NOTICE_VERSION, CONSENT_STORAGE_KEY } from '@/lib/analytics/consent';
import { markGa4Configured } from '@/lib/analytics/ga4-client';
import { ApiClientError } from '@/lib/api/client';

import { SubscribeCta } from '@/components/membership/SubscribeCta';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STRIPE_URL = 'https://checkout.stripe.test/cs_member';
let container: HTMLDivElement;
let root: Root;
let gtagCalls: unknown[][];
const realLocation = window.location;
// The page the membership button is on. GA4 sends only from a counted page (P1-5), as a real
// visitor's window.location always carries a pathname.
const nav = {
  href: '',
  origin: 'https://carsi.example.test',
  pathname: '/membership/enrol',
  search: '',
};

const checkoutEvents = () =>
  gtagCalls.filter((c) => c[0] === 'event' && c[1] === 'membership_checkout_started');

beforeEach(() => {
  mocks.post.mockReset();
  mocks.register.mockClear();
  gtagCalls = [];
  // The visitor said yes to analytics (GP-731); without it no funnel event is sent.
  window.localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ version: CONSENT_NOTICE_VERSION, analytics: true, timestamp: 'x' })
  );
  // GA4 is configured on the page (GoogleAnalytics.tsx does this after its config command).
  markGa4Configured();
  (window as unknown as { gtag: (...a: unknown[]) => void }).gtag = (...a: unknown[]) => {
    gtagCalls.push(a);
  };
  nav.href = '';
  nav.pathname = '/membership/enrol';
  Object.defineProperty(window, 'location', { configurable: true, value: nav });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  delete (window as unknown as { gtag?: unknown }).gtag;
});

async function clickStart(reason: 'lapsed' | 'none' | null = 'none') {
  act(() => root.render(createElement(SubscribeCta, { enabled: true, reason })));
  const button = container.querySelector('button');
  expect(button?.textContent).toMatch(/Start yearly membership|Renew yearly membership/);
  await act(async () => {
    button!.click();
  });
}

function setValue(name: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  expect(input, name).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  setter.call(input, value);
  input!.dispatchEvent(new Event('input', { bubbles: true }));
}

async function registerFromSubscribe() {
  // The resumed checkout runs on the register page itself.
  nav.pathname = '/register';
  mocks.params = new URLSearchParams('next=%2Fmembership%2Fenrol');
  act(() => root.render(createElement(RegisterForm)));
  act(() => {
    setValue('fullName', 'Test Buyer');
    setValue('email', 'buyer@example.com');
    setValue('password', 'correct-horse-9');
    setValue('confirmPassword', 'correct-horse-9');
  });
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  // The form navigates after a 200 ms toast delay.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
}

describe('membership_checkout_started — the shared checkout boundary', () => {
  it('a signed-in buyer: fires once with the price, then goes to Stripe', async () => {
    mocks.post.mockResolvedValue({ url: STRIPE_URL });
    await clickStart();
    expect(checkoutEvents()).toHaveLength(1);
    expect(checkoutEvents()[0][2]).toEqual({ value: 795, currency: 'AUD' });
    expect(nav.href).toBe(STRIPE_URL);
  });

  // Review r2 P1-V6-ANALYTICS-STATUS: account state never reaches third-party analytics.
  it('a lapsed member renewing: fires once with the price only, no account state', async () => {
    mocks.post.mockResolvedValue({ url: STRIPE_URL });
    await clickStart('lapsed');
    expect(checkoutEvents()).toHaveLength(1);
    expect(checkoutEvents()[0][2]).toEqual({ value: 795, currency: 'AUD' });
  });

  it('membership_view carries site state only, whatever the visitor’s membership', async () => {
    const { MembershipViewTracker } = await import('@/components/analytics/MembershipViewTracker');
    act(() => root.render(createElement(MembershipViewTracker, { checkoutEnabled: true })));
    const views = gtagCalls.filter((c) => c[0] === 'event' && c[1] === 'membership_view');
    expect(views).toHaveLength(1);
    expect(views[0][2]).toEqual({ checkout_enabled: true });
    const sent = JSON.stringify(gtagCalls);
    for (const leaked of ['membership_status', 'is_renewal', 'grace', 'lapsed', 'active']) {
      expect(sent).not.toContain(leaked);
    }
  });

  it('a refused or empty checkout fires nothing', async () => {
    mocks.post.mockResolvedValue({});
    await clickStart();
    mocks.post.mockRejectedValue(new ApiClientError('Unavailable', 503));
    await act(async () => {
      container.querySelector('button')!.click();
    });
    expect(checkoutEvents()).toHaveLength(0);
  });

  // Review r1 P1-V6-GUEST-CHECKOUT-UNTRACKED asked for the resumed checkout to reach GA4.
  // Reversed by P1-5 (force-push review, 23/11/2026): the resume runs on /register, which
  // consent.isCountedPath treats as private, so GA4 now drops it exactly as PostHog's
  // scrubPostHogEvent already did. Counting it again is an owner decision in consent.ts,
  // for both vendors at once, not an exception in one of them.
  it('a guest: the link opens register and fires nothing; the checkout resumed on /register still goes to Stripe but sends no GA4 event', async () => {
    act(() => root.render(createElement(SubscribeCta, { enabled: true, reason: null })));
    const link = container.querySelector('a');
    expect(link?.textContent).toContain('Start yearly membership');
    expect(link?.getAttribute('href')).toBe('/register?next=%2Fmembership%2Fenrol');
    expect(mocks.post).not.toHaveBeenCalled();
    expect(checkoutEvents()).toHaveLength(0);

    act(() => root.unmount());
    root = createRoot(container);
    mocks.post.mockResolvedValue({ url: STRIPE_URL });
    await registerFromSubscribe();
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(mocks.post).toHaveBeenLastCalledWith('/api/lms/subscription/checkout', {
      analytics_consent: 'granted',
    });
    expect(nav.href).toBe(STRIPE_URL);
    expect(checkoutEvents()).toHaveLength(0);
  });

  it('a guest whose resumed checkout fails fires nothing and lands on /membership/enrol', async () => {
    mocks.post.mockRejectedValue(new Error('checkout unavailable'));
    await registerFromSubscribe();
    expect(nav.href).toBe('/membership/enrol');
    expect(checkoutEvents()).toHaveLength(0);
  });
});
