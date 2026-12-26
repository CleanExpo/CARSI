// @vitest-environment jsdom
/**
 * /subscribe "Start membership": a logged-out buyer gets a link to register in-flow
 * (`/register?next=%2Fsubscribe`). A signed-in buyer (reason "none") is sent to the Stripe URL.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (orig) => ({
  ...(await orig<typeof import('@/lib/api/client')>()),
  apiClient: { post },
}));

import { SubscribeCta } from '../../../app/(public)/subscribe/SubscribeCta';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const realLocation = window.location;
const nav = { href: '' };

beforeEach(() => {
  post.mockReset();
  nav.href = '';
  Object.defineProperty(window, 'location', { configurable: true, value: nav });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
});

function renderCta(reason: 'none' | null) {
  act(() => root.render(createElement(SubscribeCta, { enabled: true, reason })));
}

describe('SubscribeCta "Start membership"', () => {
  it('logged out: is a link into register, and does not call checkout', () => {
    renderCta(null);
    const link = container.querySelector('a');
    expect(link?.textContent).toContain('Start yearly membership');
    expect(link?.getAttribute('href')).toBe('/register?next=%2Fmembership%2Fenrol');
    expect(container.querySelector('button')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('signed in: goes to the Stripe Checkout URL', async () => {
    post.mockResolvedValue({ url: 'https://checkout.stripe.test/cs_1' });
    renderCta('none');
    const button = container.querySelector('button');
    expect(button?.textContent).toContain('Start membership');
    await act(async () => {
      button!.click();
    });
    expect(nav.href).toBe('https://checkout.stripe.test/cs_1');
  });
});
