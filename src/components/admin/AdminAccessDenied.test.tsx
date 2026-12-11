// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { formSurfaceStyles } from '@/components/ui/form-surface';

import { AdminAccessDenied } from './AdminAccessDenied';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// GP-829 (11/12/2026): this card renders outside AdminShell, so nothing above it sets a light
// text colour. The shared Input and Label set none of their own, so the typed text, labels and
// caret inherited the page's dark text on a dark card and the fields looked empty.

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<AdminAccessDenied />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function classesOf(el: Element | null): string[] {
  expect(el).not.toBeNull();
  return (el?.getAttribute('class') ?? '').split(/\s+/);
}

function expectAll(el: Element | null, styles: string) {
  const have = classesOf(el);
  for (const cls of styles.split(/\s+/)) expect(have).toContain(cls);
}

describe('AdminAccessDenied on its dark card', () => {
  const dark = formSurfaceStyles.dark;

  it.each(['admin-email', 'admin-password'])(
    'gives the %s field light typed text, placeholder and caret on a dark fill',
    (id) => {
      const input = container.querySelector(`#${id}`);
      expectAll(input, dark.input);
      // The caret is drawn in the text colour (caret-color: auto), so a light text class
      // is what keeps it visible; no other caret class may override it.
      expect(classesOf(input).some((c) => c.startsWith('caret-'))).toBe(false);
    }
  );

  it.each(['admin-email', 'admin-password'])('gives the %s label light text', (id) => {
    expectAll(container.querySelector(`label[for="${id}"]`), dark.label);
  });

  it('sets the dark surface on the card itself instead of relying on the page behind it', () => {
    const input = container.querySelector('#admin-email');
    const card = input?.closest('[class*="bg-[#111827]"]') ?? null;
    expectAll(card, dark.card);
  });
});
