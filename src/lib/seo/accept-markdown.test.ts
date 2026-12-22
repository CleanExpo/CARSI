import { describe, expect, it } from 'vitest';

import { prefersMarkdown } from './accept-markdown';

describe('prefersMarkdown', () => {
  it('stays on HTML for a browser Accept list', () => {
    expect(prefersMarkdown('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8')).toBe(
      false
    );
    expect(prefersMarkdown('text/html')).toBe(false);
    expect(prefersMarkdown(null)).toBe(false);
  });

  it('serves markdown when that is the only type, or it outranks HTML', () => {
    expect(prefersMarkdown('text/markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown, text/html;q=0.9')).toBe(true);
    expect(prefersMarkdown('text/html;q=0.8, text/markdown;q=0.9')).toBe(true);
  });

  it('keeps HTML when markdown and HTML tie, or markdown is refused', () => {
    expect(prefersMarkdown('text/markdown, text/html')).toBe(false);
    expect(prefersMarkdown('text/html;q=0.9, text/markdown;q=0.9')).toBe(false);
    expect(prefersMarkdown('text/markdown;q=0')).toBe(false);
  });
});
