// @vitest-environment jsdom

import { act, createContext, createElement, useContext, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CECCalculator } from './CECCalculator';

// These tests drive the real CECCalculator the way a person does: pick a discipline, pick a
// certification level, read the result. Earlier tests rendered the result actions on their own,
// or read the source text, so a calculator that passed the wrong count (or wrote its own copy of
// the wording) still passed them. Here only the outside edges are replaced:
// - next/link becomes a plain <a> that keeps every prop;
// - the Radix Select becomes buttons, because jsdom cannot open a Radix menu;
// - the approved wording becomes a sentinel, so the page must render the owner's value.

const WORDING_SENTINEL = 'WORDING-FROM-OWNER-7f3a';

vi.mock('next/link', () => ({
  default: ({ children, ...props }: { href: string; children: ReactNode }) =>
    createElement('a', props, children),
}));

vi.mock('@/lib/iicrc/approved-wording', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  APPROVED_FOR_IICRC_CECS: 'WORDING-FROM-OWNER-7f3a',
}));

vi.mock('@/components/ui/select', () => {
  const Pick = createContext<(v: string) => void>(() => {});
  return {
    Select: ({ onValueChange, children }: { onValueChange: (v: string) => void; children: ReactNode }) =>
      createElement(Pick.Provider, { value: onValueChange }, children),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => createElement('div', null, children),
    SelectItem: ({ value, children }: { value: string; children: ReactNode }) => {
      const pick = useContext(Pick);
      return createElement('button', { type: 'button', 'data-pick': value, onClick: () => pick(value) }, children);
    },
  };
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

// The calculator reads the clock when it computes a result, so each test sets the date first.
async function renderAt(isoDate: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(isoDate));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(createElement(CECCalculator)));
}

function pick(value: string) {
  const el = container.querySelector<HTMLButtonElement>(`[data-pick="${value}"]`);
  if (!el) throw new Error(`no option ${value}`);
  act(() => el.click());
}

function resultLinks() {
  return [...container.querySelectorAll('a')].map((a) => ({
    href: a.getAttribute('href'),
    text: (a.textContent ?? '').trim(),
    label: a.getAttribute('aria-label'),
    classes: (a.getAttribute('class') ?? '').split(/\s+/),
  }));
}

// Each link must wrap on a narrow phone with large text: no fixed height, no nowrap.
function expectWraps(links: ReturnType<typeof resultLinks>) {
  for (const l of links) {
    expect(l.classes).toEqual(expect.arrayContaining(['whitespace-normal', 'h-auto', 'max-w-full']));
    expect(l.classes).not.toContain('whitespace-nowrap');
  }
}

afterEach(() => {
  if (root) act(() => root.unmount());
  container?.remove();
  vi.useRealTimers();
});

describe('CEC calculator, used the way a person uses it', () => {
  it('a WRT technician with approvals current sees the approved list first, then related courses', async () => {
    await renderAt('2026-12-15T00:00:00Z');
    pick('WRT');
    pick('technician');
    const links = resultLinks();
    expect(links.map((l) => l.href)).toEqual(['/iicrc-cec-courses', '/courses?discipline=WRT']);
    expect(links.map((l) => l.text)).toEqual([
      `See CARSI courses ${WORDING_SENTINEL}`,
      'Browse related CARSI courses',
    ]);
    expectWraps(links);
  });

  it('with no current approvals it offers only the related courses, never an empty approved list', async () => {
    await renderAt('2099-01-01T00:00:00Z');
    pick('WRT');
    pick('technician');
    expect(resultLinks().map((l) => l.href)).toEqual(['/courses?discipline=WRT']);
  });

  it('every link is named for screen readers by its visible text first', async () => {
    await renderAt('2026-12-15T00:00:00Z');
    pick('WRT');
    pick('technician');
    const links = resultLinks();
    expect(links.length).toBe(2);
    for (const l of links) {
      expect(l.text.length).toBeGreaterThan(0);
      expect((l.label ?? l.text).startsWith(l.text)).toBe(true);
    }
  });

  it('a person with no certification gets the related-courses link, named by its text', async () => {
    await renderAt('2026-12-15T00:00:00Z');
    pick('WRT');
    pick('none');
    const links = resultLinks();
    expect(links.map((l) => l.href)).toEqual(['/courses?discipline=WRT']);
    expect(links[0].text).toBe('Browse related CARSI courses');
    expect((links[0].label ?? links[0].text).startsWith(links[0].text)).toBe(true);
    expectWraps(links);
  });
});
