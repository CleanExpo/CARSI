/**
 * `<Button asChild>` wraps its child (a link) in the button's styling. It must render that
 * child. It used to drop it: the asChild branch spread `props` but not `children`, so the
 * Slot had nothing to render and every link-button became an empty string. Live effect,
 * observed 15/12/2026: the CEC calculator result on /courses showed no button at all, and the
 * organisation completion banner lost "View credential", "Download PDF" and "Return to
 * program hub".
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Button } from '@/components/ui/button';

describe('Button asChild', () => {
  it('renders the child link, its text and the button styling', () => {
    const html = renderToStaticMarkup(
      createElement(Button, { asChild: true }, createElement('a', { href: '/x' }, 'Hello')),
    );
    expect(html).toContain('href="/x"');
    expect(html).toContain('>Hello</a>');
    expect(html).toMatch(/^<a [^>]*class="[^"]*inline-flex/);
  });

  it('still renders a plain button with its text', () => {
    const html = renderToStaticMarkup(createElement(Button, null, 'Save'));
    expect(html).toMatch(/^<button[^>]*>Save<\/button>$/);
  });
});
