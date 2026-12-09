// @vitest-environment jsdom
/**
 * Renders the real /registrant-hub page to HTML and checks what a visitor and a crawler get:
 * one h1, the planner, every standard row, valid JSON-LD (BreadcrumbList, WebPage, FAQPage),
 * the independence note, and no IICRC logo image.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ThemeProvider', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/registrant-hub',
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import RegistrantHubPage, { metadata } from '../../../app/(public)/registrant-hub/page';
import { INDEPENDENCE_NOTE, REGISTRANT_HUB_FAQS, hubStandardRows } from './registrant-hub';

describe('rendered /registrant-hub', () => {
  const html = renderToStaticMarkup(<RegistrantHubPage />);
  const doc = new DOMParser().parseFromString(html, 'text/html');

  it('has exactly one h1 and the planner form', () => {
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('form[aria-label="CEC renewal planner"]')).not.toBeNull();
    expect(doc.querySelector('#cec-planner')).not.toBeNull();
  });

  it('lists every standard row, Australian adoption first', () => {
    const rows = [...doc.querySelectorAll('#standards ~ * th[scope="row"], th[scope="row"]')].map(
      (th) => th.textContent?.trim()
    );
    const expected = hubStandardRows().map((r) => r.name);
    expect(rows.slice(0, expected.length)).toEqual(expected);
  });

  it('emits parseable BreadcrumbList, WebPage and FAQPage JSON-LD', () => {
    const blocks = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
      JSON.parse(s.textContent ?? '')
    );
    const types = blocks.map((b) => b['@type']);
    expect(types).toEqual(expect.arrayContaining(['BreadcrumbList', 'WebPage', 'FAQPage']));
    const faq = blocks.find((b) => b['@type'] === 'FAQPage');
    expect(faq.mainEntity).toHaveLength(REGISTRANT_HUB_FAQS.length);
  });

  it('carries the independence note and shows no IICRC logo', () => {
    expect(doc.body.textContent).toContain(INDEPENDENCE_NOTE);
    for (const img of doc.querySelectorAll('img')) {
      expect(`${img.getAttribute('src')} ${img.getAttribute('alt')}`).not.toMatch(/iicrc/i);
    }
  });

  it('opens every outside link in a new tab without leaking the opener', () => {
    for (const a of doc.querySelectorAll('a[target="_blank"]')) {
      expect(a.getAttribute('rel')).toContain('noopener');
    }
  });

  it('sets a canonical URL, a title under 70 characters and a description under 300', () => {
    expect(metadata.alternates?.canonical).toBe('https://carsi.com.au/registrant-hub');
    expect(String(metadata.title).length).toBeLessThanOrEqual(70);
    expect(String(metadata.description).length).toBeLessThanOrEqual(300);
  });
});
