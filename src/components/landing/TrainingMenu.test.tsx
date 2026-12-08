// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PUBLIC_PRIMARY_NAV, PUBLIC_TRAINING_MENU } from '@/lib/navigation/public-nav';
import { carsiCoachingMonthlyPath } from '@/lib/marketing/carsi-coaching-monthly';

import { TrainingMenu } from './TrainingMenu';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

function mount(variant: 'desktop' | 'mobile') {
  act(() => {
    root = createRoot(container);
    root.render(createElement(TrainingMenu, { variant, tone: 'light' }));
  });
}

function button(): HTMLButtonElement {
  const el = container.querySelector('button');
  if (!el) throw new Error('no button rendered');
  return el;
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
});

describe('training & pricing nav', () => {
  it('lists commercial destinations without duplicating primary flat links', () => {
    const hrefs = PUBLIC_TRAINING_MENU.items.map((i) => i.href);
    expect(hrefs).toContain('/pricing');
    expect(hrefs).toContain(carsiCoachingMonthlyPath);
    expect(PUBLIC_PRIMARY_NAV.map((i) => i.href)).not.toContain('/pricing');
    expect(PUBLIC_PRIMARY_NAV.map((i) => i.href)).not.toContain(carsiCoachingMonthlyPath);
  });

  it('renders a closed button with aria-expanded and aria-controls', () => {
    mount('desktop');
    const b = button();
    expect(b.textContent).toContain('Training & pricing');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    const panel = container.querySelector(`[id="${b.getAttribute('aria-controls')}"]`);
    expect(panel).not.toBeNull();
    expect(panel?.hasAttribute('hidden')).toBe(true);
  });

  it('opens on click and shows pricing, coaching, and costs links', () => {
    mount('desktop');
    act(() => button().click());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    const panel = container.querySelector(`[id="${button().getAttribute('aria-controls')}"]`);
    const hrefs = Array.from(panel?.querySelectorAll('a') ?? []).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(PUBLIC_TRAINING_MENU.items.map((i) => i.href));
  });

  it('tags Business Coaching with coaching_cta for analytics', () => {
    mount('desktop');
    act(() => button().click());
    const coaching = Array.from(
      container.querySelectorAll(`a[href="${carsiCoachingMonthlyPath}"]`)
    ).find((a) => a.getAttribute('data-carsi-event') === 'coaching_cta');
    expect(coaching).toBeTruthy();
    expect(coaching?.getAttribute('data-carsi-context')).toBe('nav:training-menu');
  });

  it('closes on Escape and returns focus to the button', () => {
    mount('desktop');
    act(() => button().click());
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button());
  });
});

describe('training menu header wiring', () => {
  it('is rendered by the public header and the mobile menu', async () => {
    const { readFileSync } = await import('node:fs');
    const navbar = readFileSync('src/components/landing/PublicNavbar.tsx', 'utf8');
    const mobile = readFileSync('src/components/landing/MobileNav.tsx', 'utf8');
    expect(navbar).toMatch(/<TrainingMenu variant="desktop"/);
    expect(mobile).toMatch(/<TrainingMenu variant="mobile"/);
  });
});