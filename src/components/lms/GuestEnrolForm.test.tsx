import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { QUICK_ENROL_CARD_ATTR } from '../../../scripts/check-live-buy-path.mjs';

import {
  GuestEnrolForm,
  guestCheckoutRefusalDestination,
  guestEnrolEmailIsUsable,
} from './GuestEnrolForm';

/**
 * WS1 fix 4 (GP-543, directive break 6). Observed live on carsi.com.au on 2026-09-03: the paid
 * quick-enrol form said "create your account and pay securely in one step" and required a
 * password, but only the email and name reached checkout; the password was discarded. A buyer
 * who abandoned checkout had no account and saw "Invalid credentials" on sign-in, and a buyer
 * who paid was asked to set a password again on the confirmation page.
 *
 * The form is rendered here exactly as the browser receives it, in every mode. The copy, the
 * password field, the team-purchase options and the submit button must all follow the same
 * free-or-paid decision: the one the submit handler uses to choose between the free endpoint
 * and Stripe Checkout.
 */

const OLD_PAID_PROMISE = 'create your account and pay securely in one step';
const FREE_PROMISE = 'create your account and start learning in one step';
const FREE_BUTTON = 'Enrol free & start';
const TEAM_OPTIONS_LEGEND = 'Who is this for?';

/** The text a browser would show: tags dropped, React's escapes undone. */
function shownText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The id of the input with this autocomplete, which its label must point at. */
function labelledFieldId(html: string, autocomplete: string): string {
  const input = html.match(new RegExp(`<input\\b[^>]*\\bautocomplete="${autocomplete}"[^>]*>`, 'i'));
  const id = input?.[0].match(/\sid="([^"]+)"/)?.[1];
  expect(id, autocomplete).toBeTruthy();
  expect(html).toContain(`for="${id}"`);
  return id ?? '';
}

function render(props: {
  slug: string;
  priceAud: number;
  isFree: boolean;
  showTeamOption?: boolean;
}): string {
  return renderToStaticMarkup(<GuestEnrolForm {...props} />);
}

describe('GuestEnrolForm: the promise, the fields and the button all match what the form does', () => {
  it('paid: asks for no password, says the account is set up after payment, and offers to pay', () => {
    const html = render({ slug: 'using-atp-to-create-protocols', priceAud: 20, isFree: false });
    expect(html).not.toContain('id="guest-password"');
    expect(html).not.toContain('type="password"');
    const text = shownText(html);
    expect(text).not.toContain(OLD_PAID_PROMISE);
    expect(text).not.toMatch(/create your account and pay/i);
    expect(text).toMatch(/after payment/i);
    expect(text).toMatch(/sign in there if you already have one/i);
    expect(text).toContain('Continue to pay — $20 AUD');
    expect(text).not.toContain(FREE_BUTTON);
    expect(html).toMatch(/autocomplete="email"/i);
    expect(html).toMatch(/autocomplete="name"/i);
    expect(labelledFieldId(html, 'name')).toBeTruthy();
    expect(labelledFieldId(html, 'email')).toBeTruthy();
  });

  it('free: keeps the password field, the one-step promise and the free button, which the free endpoint honours', () => {
    const html = render({ slug: 'using-air-scrubbers-and-afds', priceAud: 0, isFree: true });
    expect(html).toContain('type="password"');
    expect(html).toContain('minLength="8"');
    const text = shownText(html);
    expect(text).toContain(FREE_PROMISE);
    expect(text).toContain(FREE_BUTTON);
    expect(text).not.toMatch(/after payment/i);
    expect(text).not.toMatch(/Continue to pay/);
  });

  it('a zero-price course is the free path everywhere, even when the flag is off: copy, field, button and options agree', () => {
    const html = render({ slug: 'zero-priced', priceAud: 0, isFree: false, showTeamOption: true });
    expect(html).toContain('type="password"');
    const text = shownText(html);
    expect(text).toContain(FREE_PROMISE);
    expect(text).toContain(FREE_BUTTON);
    expect(text).not.toMatch(/Continue to pay/);
    expect(text).not.toMatch(/after payment/i);
    expect(text).not.toContain(TEAM_OPTIONS_LEGEND);
  });

  it('a paid course with the team option still offers seats, with the paid copy', () => {
    const html = render({ slug: 'paid-team', priceAud: 149, isFree: false, showTeamOption: true });
    const text = shownText(html);
    expect(text).toContain(TEAM_OPTIONS_LEGEND);
    expect(text).toMatch(/after payment/i);
    expect(html).not.toContain('id="guest-password"');
    expect(text).toContain('Continue to pay — $149 AUD');
  });

  it('empty or broken email never reaches a request', () => {
    expect(guestEnrolEmailIsUsable('')).toBe(false);
    expect(guestEnrolEmailIsUsable('   ')).toBe(false);
    expect(guestEnrolEmailIsUsable('not-an-email')).toBe(false);
    expect(guestEnrolEmailIsUsable('a b@carsi.com.au')).toBe(false);
    expect(guestEnrolEmailIsUsable('buyer@carsi.com.au')).toBe(true);
  });

  it('two buy forms on one page keep their own field names', () => {
    const html = renderToStaticMarkup(
      <>
        <GuestEnrolForm slug="water" priceAud={20} isFree={false} />
        <GuestEnrolForm slug="fire" priceAud={20} isFree={false} />
      </>
    );
    expect(html.match(/autocomplete="name"/gi)).toHaveLength(2);
    expect(html.match(/autocomplete="email"/gi)).toHaveLength(2);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('positive control: the pre-fix paid copy fails the paid checks', () => {
    expect(OLD_PAID_PROMISE).toMatch(/create your account and pay/i);
    expect(OLD_PAID_PROMISE).not.toMatch(/after payment/i);
  });
});

describe('guestCheckoutRefusalDestination — already-enrolled checkout 409', () => {
  it('sends a provisional guest to set-password, not back into Stripe', () => {
    expect(
      guestCheckoutRefusalDestination({
        already_enrolled: true,
        needs_password_setup: true,
        reset_path:
          '/forgot-password?paid=1&email=buyer%40carsi.com.au&next=%2Fdashboard%2Flearn%2Flevel-1-mould-remediation-2cc96b85',
        learn_path: '/dashboard/learn/level-1-mould-remediation-2cc96b85',
      })
    ).toBe(
      '/forgot-password?paid=1&email=buyer%40carsi.com.au&next=%2Fdashboard%2Flearn%2Flevel-1-mould-remediation-2cc96b85'
    );
  });

  it('sends an established guest to sign in', () => {
    expect(
      guestCheckoutRefusalDestination({
        already_enrolled: true,
        login_path: '/login?next=%2Fdashboard%2Flearn%2Fodour-control',
        learn_path: '/dashboard/learn/odour-control',
      })
    ).toBe('/login?next=%2Fdashboard%2Flearn%2Fodour-control');
  });

  it('ignores an off-site reset path', () => {
    expect(
      guestCheckoutRefusalDestination({
        already_enrolled: true,
        needs_password_setup: true,
        reset_path: 'https://evil.example/reset',
        learn_path: '/dashboard/learn/x',
      })
    ).toBe('/dashboard/learn/x');
  });

  it('does nothing when the response is not an already-enrolled refusal', () => {
    expect(guestCheckoutRefusalDestination({ checkout_url: 'https://stripe.test' } as never)).toBe(
      null
    );
  });
});

/**
 * GP-674. The daily live buy-path guard reads ONLY the quick-enrol card, found by this data
 * attribute, and goes red when the card is missing from a paid course page. The attribute name
 * is imported from the guard, so renaming it on either side fails here rather than in the
 * daily run against production.
 */
describe('GuestEnrolForm: carries the attribute the live buy-path guard selects', () => {
  it.each([
    ['paid', { slug: 'using-atp-to-create-protocols', priceAud: 20, isFree: false }],
    ['free', { slug: 'using-air-scrubbers-and-afds', priceAud: 0, isFree: true }],
  ])('%s: the <form> itself carries the guard attribute', (_mode, props) => {
    const html = render(props);
    expect(html).toMatch(new RegExp(`^<form[^>]*\\s${QUICK_ENROL_CARD_ATTR}=""`));
  });
});
