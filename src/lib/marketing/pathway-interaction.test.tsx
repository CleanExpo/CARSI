// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PathwayPlanner } from '../../../app/(public)/pathway/PathwayPlanner';
import { roles } from './pathway-planner';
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
