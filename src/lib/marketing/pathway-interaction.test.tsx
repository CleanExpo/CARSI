// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PathwayPlanner } from '../../../app/(public)/pathway/PathwayPlanner';
import { roles, courseSlugs } from './pathway-planner';
import { INDIVIDUAL_MEMBERSHIP } from '@/lib/lms/membership-prices';

const { inspectLink } = vi.hoisted(() => ({ inspectLink: vi.fn() }));
vi.mock('next/link', async (importOriginal) => {
  const { default: Link } = await importOriginal<typeof import('next/link')>();
  return {
    default: (props: ComponentProps<typeof Link>) => {
      inspectLink(props.href, props.prefetch);
      return <Link {...props} />;
    },
  };
});

it('disables speculative requests for every answer-dependent course link', async () => {
  inspectLink.mockClear();
  await hydrate();
  act(() => edit('role', '2'));
  const study = () => inspectLink.mock.calls.filter(([href]) => href.startsWith('/courses/'));
  expect(study()).toHaveLength(0);
  act(() => edit('confidence', '1'));
  act(() => edit('role', '0'));
  expect(study().length).toBeGreaterThanOrEqual(2);
  for (const [href, prefetch] of study()) {
    expect(href).toBe('/courses/' + roles[2].course);
    expect(prefetch).toBe(false);
  }
});

let root: Root | undefined;
const planner = (
  <PathwayPlanner enabled={false} courses={[{ slug: roles[2].course, title: 'Study' }]} />
);
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
function edit(id: string, value: string) {
  const el = field(id);
  const dropdown = el.tagName === 'SELECT';
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(dropdown ? 'change' : 'input', { bubbles: true }));
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div id="mount">' + renderToString(planner) + '</div>';
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
async function hydrate() {
  await act(async () => {
    root = hydrateRoot(field('mount'), planner);
  });
}
it('authorises edits only after hydration, then keeps selections and both amounts', async () => {
  const controls = document.querySelectorAll('input, select, button');
  expect(controls.length).toBe(10);
  expect(Array.from(controls).every((el) => el.matches(':disabled'))).toBe(true);
  await hydrate();
  expect(Array.from(controls).every((el) => el.matches(':enabled'))).toBe(true);
  act(() => edit('role', '2'));
  act(() => edit('confidence', '1'));
  act(() => edit('exam', '30'));
  act(() => edit('quote', '25'));
  expect(field('role').value).toBe('2');
  expect(field('confidence').value).toBe('1');
  expect(field('external-total').textContent).toBe('$55.00');
  expect(field('recommendation').textContent).toContain(roles[2].task);
  expect(field('recommendation').querySelector('ol a')?.getAttribute('data-carsi-context')).toBe(
    'hub:pathway:course'
  );
});
it('keeps batched edits and clears extras when reset and quote arrive together', async () => {
  await hydrate();
  act(() => edit('exam', '30'));
  act(() => {
    document.querySelector('button')!.click();
    edit('quote', '25');
  });
  expect(field('exam').value).toBe('0');
  expect(field('external-total').textContent).toBe('$25.00');
  act(() => {
    edit('exam', '30');
    edit('travel', '10');
    edit('practice', '15');
  });
  expect(field('external-total').textContent).toBe('$65.00');
  const dollars = INDIVIDUAL_MEMBERSHIP.amountCents / 100 + 15;
  expect(field('annual-total').textContent).toBe(
    new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(dollars)
  );
});

it('renders each answer pair in the right order without speculative course requests', async () => {
  await hydrate();
  const courses = courseSlugs.map((slug) => ({ slug, title: slug }));
  act(() => root!.render(<PathwayPlanner courses={courses} enabled={false} />));
  for (const [index, role] of roles.entries()) {
    act(() => edit('role', String(index)));
    for (const level of ['0', '1', '2']) {
      inspectLink.mockClear();
      act(() => edit('confidence', level));
      const order = level === '2' ? [role.next, role.course] : [role.course, role.next];
      const links = Array.from(field('recommendation').querySelectorAll('ol a'));
      expect(links.map((l) => l.getAttribute('href'))).toEqual(
        order.map((slug) => '/courses/' + slug)
      );
      expect(links.map((l) => l.getAttribute('data-carsi-event'))).toEqual([
        'course_cta',
        'course_cta',
      ]);
      expect(links.map((l) => l.textContent)).toEqual(order);
      expect(links.map((l) => l.getAttribute('data-carsi-context'))).toEqual([
        'hub:pathway:course',
        'hub:pathway:course',
      ]);
      const calls = inspectLink.mock.calls.filter(([href]) => href.startsWith('/courses/'));
      expect(calls.length).toBeGreaterThanOrEqual(2);
      for (const [, prefetch] of calls) expect(prefetch).toBe(false);
    }
  }
  act(() => root!.render(<PathwayPlanner courses={[]} enabled={false} />));
  expect(field('recommendation').textContent).toContain(roles[roles.length - 1].task);
  expect(field('recommendation').textContent).toContain('couldn’t confirm a published course');
  expect(field('recommendation').querySelector('ol a')).toBeNull();
});
it('accepts the previous exam value when re-entered immediately after reset', async () => {
  await hydrate();
  act(() => edit('quote', '25'));
  act(() => edit('exam', '30'));
  act(() => {
    document.querySelector('button')!.click();
    edit('exam', '30');
    edit('quote', '50');
  });
  expect(field('exam').value).toBe('30');
  expect(field('external-total').textContent).toBe('$80.00');
});
it('keeps cents and identifies each provider, including edits after a prefilled zero', async () => {
  await hydrate();
  act(() => edit('quote', '20.21'));
  act(() => edit('practice', '0.32'));
  expect(field('external-total').textContent).toBe('$20.21');
  expect(field('external-total').previousElementSibling?.textContent).toMatch(/^External training/);
  expect(field('annual-total').textContent).toBe('$795.32');
  expect(field('annual-total').previousElementSibling?.textContent).toMatch(/^CARSI/);
  act(() => edit('exam', field('exam').value + '999999.99'));
  expect(field('exam').getAttribute('aria-invalid')).toBe('false');
  expect(field('external-total').textContent).toBe('$1,000,020.20');
});
it.each(['onlineHours', 'externalHours'])('explains the limit on %s', async (id) => {
  await hydrate();
  act(() => edit('quote', '0'));
  act(() => edit(id, '8760.01'));
  expect(field('annual-total')).toBeNull();
  expect(field(id).getAttribute('aria-invalid')).toBe('true');
  expect(field(id).getAttribute('aria-describedby')).toBe(id + '-error');
  expect(field(id + '-error').textContent).toContain('8760');
  act(() => edit(id, '8760'));
  expect(field(id).getAttribute('aria-invalid')).toBe('false');
  expect(field('annual-total')).not.toBeNull();
});
it.each(['paste', 'drop'])(
  'rejects a multiline %s before the browser can join amounts',
  async (kind) => {
    await hydrate();
    act(() => edit('quote', '12'));
    const ev = new Event(kind, { bubbles: true, cancelable: true });
    Object.defineProperty(ev, kind === 'paste' ? 'clipboardData' : 'dataTransfer', {
      value: { getData: () => '10\r\n10' },
    });
    act(() => {
      field('quote').dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(field('external-total')).toBeNull();
    expect(field('quote').getAttribute('aria-invalid')).toBe('true');
    expect(field('quote-error').textContent).toMatch(/one amount/i);
    act(() => edit('quote', '10'));
    expect(field('external-total').textContent).toBe('$10.00');
  }
);

it('applies the hourly rate to each option and rounds to cents', async () => {
  await hydrate();
  for (const [id, value] of Object.entries({
    quote: '100',
    externalHours: '2.25',
    onlineHours: '1.5',
    rate: '25.50',
  })) {
    act(() => edit(id, value));
  }
  expect(field('external-total').textContent).toBe('$157.38');
  expect(field('annual-total').textContent).toBe('$833.25');
});
it('resets rejected transfers and permits a single copied spreadsheet value', async () => {
  await hydrate();
  const paste = (text: string) => {
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } });
    act(() => {
      field('quote').dispatchEvent(ev);
    });
    return ev.defaultPrevented;
  };
  expect(paste('20\r\n30')).toBe(true);
  act(() => document.querySelector('button')!.click());
  expect(field('quote-error')).toBeNull();
  expect(paste('20\r\n')).toBe(false);
  act(() => edit('quote', '20'));
  expect(field('external-total').textContent).toBe('$20.00');
});
