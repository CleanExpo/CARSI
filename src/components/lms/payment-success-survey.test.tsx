// @vitest-environment jsdom
/**
 * The payment-success page with and without the purchase survey (Authority Machine slice 1b).
 *
 * The golden file was captured from the page BEFORE the survey existed, so the flag-off test
 * proves the guest's screen is byte-for-byte what it was. The flag-on tests prove the survey
 * can never stand between a buyer and "Start lesson 1": a choice, a skip and a failed save
 * all leave the password form usable.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  search: 'session_id=cs_test_guest',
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
  return {
    ApiClientError,
    apiClient: {
      post: vi.fn(async () => {
        throw new ApiClientError('unauthorised', 401);
      }),
    },
  };
});

import { PaymentSuccessClient } from '../../../app/(public)/courses/[slug]/payment-success/PaymentSuccessClient';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const GOLDEN = resolve(
  process.cwd(),
  'src/components/lms/__fixtures__/payment-success-guest-setup.golden.html'
);

let container: HTMLDivElement;
let root: Root | null = null;
let surveyPosts: Array<Record<string, unknown>>;
let surveyResponse: () => Promise<Response>;
let completionPosts: Array<Record<string, unknown>>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  surveyPosts = [];
  completionPosts = [];
  surveyResponse = async () => jsonResponse({ saved: true });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/lms/checkout/session')) {
        // The route's real shape: it always returns the paid session's course_slug (UNI-4231).
        return jsonResponse({
          email: 'guest@example.test',
          guest_checkout: true,
          course_slug: 'moisture-meters-readings-and-dry-standards',
        });
      }
      if (url === '/api/lms/checkout/survey') {
        surveyPosts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return surveyResponse();
      }
      if (url === '/api/lms/enrollments/guest-complete') {
        completionPosts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        // A refusal keeps the page in place (a success would navigate away, which jsdom cannot).
        return jsonResponse({ detail: 'Stopped by the test after the request was sent' }, 400);
      }
      return jsonResponse({}, 404);
    })
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
});

async function renderGuestSetup(props: Record<string, unknown>) {
  await act(async () => {
    root = createRoot(container);
    root.render(createElement(PaymentSuccessClient, props));
  });
  // Let the confirm -> session lookup chain settle into the guest_setup phase.
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  expect(container.textContent).toContain('Payment successful');
  expect(container.querySelector('#ps-password')).not.toBeNull();
}

function lessonButton(): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll<HTMLButtonElement>('button[type="submit"]')).find(
    (b) => b.textContent?.includes('Start lesson 1')
  );
  if (!button) throw new Error('Start lesson 1 button not rendered');
  return button;
}

function typeInto(selector: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`${selector} not rendered`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/**
 * Proves the guest can really finish setup: types a name and password, presses
 * "Start lesson 1", and checks the completion request left with exactly what was typed.
 * Checking `disabled` flags alone passed with a non-interactive form (release-gate P1).
 */
/**
 * jsdom ignores `inert`, `aria-hidden` and disabled fieldsets when dispatching events, so a
 * frozen form still "submits" in tests (release-gate P1, second round). Check the element and
 * every ancestor for the attributes a real browser honours.
 */
function expectInteractive(selector: string) {
  const el = container.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`${selector} not rendered`);
  expect((el as HTMLInputElement | HTMLButtonElement).disabled ?? false).toBe(false);
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    expect(node.hasAttribute('inert'), `${selector} sits inside an inert element`).toBe(false);
    expect(node.getAttribute('aria-hidden'), `${selector} sits inside aria-hidden`).not.toBe('true');
    expect(node.hidden, `${selector} sits inside a hidden element`).toBe(false);
    expect(node.style.pointerEvents, `${selector} has pointer-events none`).not.toBe('none');
    if (node.tagName === 'FIELDSET') {
      expect((node as HTMLFieldSetElement).disabled, `${selector} sits inside a disabled fieldset`).toBe(false);
    }
  }
}

function openTag(el: Element): string {
  const attrs = Array.from(el.attributes)
    .map((a) => `${a.name}=${JSON.stringify(a.value)}`)
    .sort()
    .join(' ');
  return `<${el.tagName.toLowerCase()} ${attrs}>`;
}

/** The form's own markup plus the opening tag of every element that wraps it. */
function formChain(scope: Element): { form: string; wrappers: string[] } {
  const form = scope.querySelector('form');
  if (!form) throw new Error('guest password form not rendered');
  const wrappers: string[] = [];
  for (let node = form.parentElement; node && node !== scope; node = node.parentElement) {
    wrappers.push(openTag(node));
  }
  return { form: form.outerHTML, wrappers };
}

// Class tokens that let an element outside the form cover it or restyle it:
// positioning (an overlay), stacking, and Tailwind arbitrary or sibling variants.
const COVER_OR_RESTYLE = /^(fixed|absolute|sticky|inset-|-?top-|-?left-|-?right-|-?bottom-|z-|-?translate-|-m[tblrxy]?-)|&|~|^peer\b|^group\b/;

/**
 * Release-gate P1, whole class (three rounds: inert, CSS-hidden, read-only). jsdom applies
 * no stylesheet and ignores inert, so typing and clicking prove nothing about whether a
 * real browser would let the guest use the form. Instead: the form and everything wrapping
 * it must be exactly the markup that shipped before the survey (the golden file), and
 * nothing else on the screen may carry a style element or a class able to cover or restyle
 * it. Any change that makes the form unusable has to change one of those.
 */
function expectFormAsShipped(scope: Element, shippedHtml: string) {
  const shipped = document.createElement('div');
  shipped.innerHTML = shippedHtml;
  expect(formChain(scope)).toEqual(formChain(shipped));
  expect(scope.querySelectorAll('style, link').length).toBe(shipped.querySelectorAll('style, link').length);
  const form = scope.querySelector('form')!;
  for (const el of Array.from(scope.querySelectorAll('*'))) {
    if (form.contains(el) || el.contains(form)) continue;
    expect(el.getAttribute('style'), `${openTag(el)} carries an inline style`).toBeNull();
    for (const token of Array.from(el.classList)) {
      expect(COVER_OR_RESTYLE.test(token), `${openTag(el)} has class ${token}`).toBe(false);
    }
  }
}

/**
 * Release-gate P1, round four: an event handler (onKeyDown, onMouseDown, a capture listener
 * on a wrapper) leaves the markup alone yet stops a real browser from typing or pressing.
 * Fire the native events a browser fires for focus, typing and a click, and fail if any of
 * them is cancelled or focus does not land. React listens at its root, so this reaches every
 * handler on the control and on every wrapper, in both capture and bubble phases.
 */
function expectNothingCancels(el: HTMLElement, kind: 'text' | 'button') {
  const fire = (event: Event) => {
    let delivered = true;
    act(() => {
      delivered = el.dispatchEvent(event);
    });
    expect(delivered, `${event.type} on ${openTag(el)} was cancelled`).toBe(true);
  };
  const init = { bubbles: true, cancelable: true, composed: true };
  fire(new PointerEvent('pointerdown', init));
  fire(new MouseEvent('mousedown', init));
  act(() => el.focus());
  expect(document.activeElement, `${openTag(el)} did not take focus`).toBe(el);
  fire(new PointerEvent('pointerup', init));
  fire(new MouseEvent('mouseup', init));
  if (kind === 'text') {
    fire(new KeyboardEvent('keydown', { ...init, key: 'a' }));
    // React's onBeforeInput listens to textInput where the browser has it, else keypress
    // (with a character code); a real browser also fires native beforeinput. Fire all three.
    fire(new KeyboardEvent('keypress', { ...init, key: 'a', charCode: 97, keyCode: 97, which: 97 } as KeyboardEventInit));
    const textInput = new Event('textInput', init) as Event & { data: string };
    textInput.data = 'a';
    fire(textInput);
    fire(new InputEvent('beforeinput', { ...init, data: 'a', inputType: 'insertText' }));
    fire(new KeyboardEvent('keyup', { ...init, key: 'a' }));
  } else {
    fire(new KeyboardEvent('keydown', { ...init, key: 'Enter' }));
    fire(new KeyboardEvent('keyup', { ...init, key: 'Enter' }));
  }
}

async function passwordFormUsable() {
  expectFormAsShipped(container, readFileSync(GOLDEN, 'utf8'));
  expectNothingCancels(container.querySelector<HTMLElement>('#ps-full-name')!, 'text');
  expectNothingCancels(container.querySelector<HTMLElement>('#ps-password')!, 'text');
  expectNothingCancels(lessonButton(), 'button');
  expectInteractive('#ps-full-name');
  expectInteractive('#ps-password');
  lessonButton().setAttribute('data-test-lesson', '1');
  expectInteractive('[data-test-lesson="1"]');
  lessonButton().removeAttribute('data-test-lesson');
  const before = completionPosts.length;
  typeInto('#ps-full-name', 'Test Guest');
  typeInto('#ps-password', 'a-long-test-password');
  let clickDelivered = true;
  await act(async () => {
    clickDelivered = lessonButton().dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, composed: true })
    );
  });
  expect(clickDelivered, 'click on Start lesson 1 was cancelled').toBe(true);
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  expect(completionPosts.slice(before)).toEqual([
    { session_id: 'cs_test_guest', password: 'a-long-test-password', full_name: 'Test Guest' },
  ]);
}

function clickButtonWithText(text: string) {
  const button = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) => b.textContent?.trim() === text
  );
  if (!button) throw new Error(`button "${text}" not rendered`);
  act(() => button.click());
}

describe('payment-success guest screen with the survey flag off', () => {
  it('is byte-for-byte the screen that shipped before the survey existed', async () => {
    await renderGuestSetup({ surveyEnabled: false });
    if (process.env.CAPTURE_PAYMENT_SUCCESS_GOLDEN === '1') {
      writeFileSync(GOLDEN, container.innerHTML);
    }
    expect(container.innerHTML).toBe(readFileSync(GOLDEN, 'utf8'));
  });

  it('every label and the button can be read on the black card (WCAG AA, 4.5:1)', async () => {
    // Without their own colour these inherit the page's dark text: 1.14:1 and 3.47:1 measured in
    // a browser on 30/12/2026. The card is #050505 and the button #146fc2 whatever the theme.
    await renderGuestSetup({ surveyEnabled: false });
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const hex = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    /** The white text class on the element, mixed with what is behind it. */
    const whiteOn = (el: Element, behind: number[]) => {
      const match = el.className.match(/(?:^| )text-white(?:\/(\d+))?(?: |$)/);
      if (!match) throw new Error(`no text colour of its own: ${el.textContent}`);
      const alpha = Number(match[1] ?? 100) / 100;
      return behind.map((v) => 255 * alpha + v * (1 - alpha));
    };
    const card = hex('050505');
    const labels = [...container.querySelectorAll('form label')];
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      expect(contrast(whiteOn(label, card), card)).toBeGreaterThanOrEqual(4.5);
    }
    const button = lessonButton();
    const fills = [...button.className.matchAll(/(?:^| )(?:hover:)?bg-\[#([0-9a-f]{6})\]/g)];
    expect(fills).toHaveLength(2); // at rest and on hover
    for (const [, fill] of fills) {
      expect(contrast(whiteOn(button, hex(fill)), hex(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a guest can type and submit the password form (completion request fires)', async () => {
    await renderGuestSetup({ surveyEnabled: false });
    await passwordFormUsable();
  });

  it('is unchanged when the prop is absent', async () => {
    await renderGuestSetup({});
    expect(container.innerHTML).toBe(readFileSync(GOLDEN, 'utf8'));
    expect(container.textContent).not.toContain('What work do you do?');
  });
});

describe('payment-success guest screen with the survey flag on', () => {
  it('shows both optional questions and the reason for asking above the password form', async () => {
    await renderGuestSetup({ surveyEnabled: true });
    expect(container.textContent).toContain('What work do you do?');
    expect(container.textContent).toContain('How did you find us?');
    expect(container.textContent).toContain('Optional. We use your answers to decide which courses to build.');
    const html = container.innerHTML;
    expect(html.indexOf('What work do you do?')).toBeLessThan(html.indexOf('ps-password'));
    await passwordFormUsable();
  });

  it('T1b-7: tapping a choice leaves the password form usable', async () => {
    await renderGuestSetup({ surveyEnabled: true });
    clickButtonWithText('Commercial cleaning');
    await passwordFormUsable();
  });

  it('T1b-7: tapping Skip hides the survey and leaves the password form usable', async () => {
    await renderGuestSetup({ surveyEnabled: true });
    clickButtonWithText('Skip');
    expect(container.textContent).not.toContain('What work do you do?');
    expect(surveyPosts).toHaveLength(0);
    await passwordFormUsable();
  });

  it('T1b-6: a failed save never blocks Start lesson 1', async () => {
    surveyResponse = async () => jsonResponse({ detail: 'Could not save' }, 502);
    await renderGuestSetup({ surveyEnabled: true });
    clickButtonWithText('Commercial cleaning');
    clickButtonWithText('Google search');
    clickButtonWithText('Send answers');
    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }
    expect(surveyPosts).toEqual([
      {
        session_id: 'cs_test_guest',
        industry: 'commercial_cleaning',
        found_via: 'google_search',
      },
    ]);
    await passwordFormUsable();
  });
});

describe('the "form as shipped" check catches every way of making the form unusable', () => {
  const shippedHtml = () => readFileSync(GOLDEN, 'utf8');
  const surveyMarkup = '<section><p>What work do you do?</p></section>';

  function screenWith(mutate: (scope: HTMLDivElement) => void): HTMLDivElement {
    const scope = document.createElement('div');
    scope.innerHTML = shippedHtml();
    const form = scope.querySelector('form')!;
    form.insertAdjacentHTML('beforebegin', surveyMarkup);
    mutate(scope);
    return scope;
  }

  it('passes the shipped form with a plain survey above it', () => {
    expect(() => expectFormAsShipped(screenWith(() => {}), shippedHtml())).not.toThrow();
  });

  const mutants: Array<[string, (scope: HTMLDivElement) => void]> = [
    ['inert form', (s) => s.querySelector('form')!.setAttribute('inert', '')],
    ['read-only password', (s) => s.querySelector('#ps-password')!.setAttribute('readonly', '')],
    ['disabled password', (s) => s.querySelector('#ps-password')!.setAttribute('disabled', '')],
    ['CSS-hidden form', (s) => s.querySelector('form')!.classList.add('hidden')],
    ['invisible button', (s) => s.querySelector('button[type="submit"]')!.classList.add('invisible')],
    ['aria-hidden wrapper', (s) => s.querySelector('form')!.parentElement!.setAttribute('aria-hidden', 'true')],
    ['inline display none', (s) => s.querySelector('form')!.setAttribute('style', 'display:none')],
    ['wrapper pointer-events none', (s) => s.querySelector('form')!.parentElement!.classList.add('pointer-events-none')],
    ['survey overlay', (s) => s.querySelector('section')!.setAttribute('class', 'fixed inset-0 z-50')],
    ['survey sibling variant', (s) => s.querySelector('section')!.setAttribute('class', '[&~form]:hidden')],
    ['survey stylesheet', (s) => s.querySelector('section')!.insertAdjacentHTML('beforeend', '<style>form{display:none}</style>')],
    ['survey inline style', (s) => s.querySelector('section')!.setAttribute('style', 'position:fixed;inset:0')],
    ['survey pulls up over the form', (s) => s.querySelector('section')!.setAttribute('class', '-mb-40')],
  ];

  it.each(mutants)('fails on: %s', (_name, mutate) => {
    expect(() => expectFormAsShipped(screenWith(mutate), shippedHtml())).toThrow();
  });
});
