import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PublicFooter } from './PublicFooter';

/**
 * The public footer carries the cross-sell to RestoreAssist, CARSI's sister
 * product. One thing is easy to get wrong and invisible
 * once shipped: the explainer link has to land on the product-overview video rather
 * than the top of the RestoreAssist marketing home. That depends on the
 * `#overview` fragment surviving; drop it and the link still returns 200, so
 * only an assertion on the href catches it.
 *
 * External targets are also pinned to noopener/noreferrer here: a
 * target="_blank" without them hands the opened page a live window.opener
 * reference back into carsi.com.au.
 */

const RESTOREASSIST_HOME = 'https://restoreassist.app';
const RESTOREASSIST_EXPLAINER = 'https://restoreassist.app/#overview';

describe('PublicFooter — RestoreAssist cross-sell', () => {
  it('the footer does not publish a staff login', () => {
    const html = renderToStaticMarkup(<PublicFooter />);
    expect(html).not.toContain('Staff login');
    expect(html).not.toContain('href="/admin"');
  });

  it('the footer links to RestoreAssist', () => {
    const html = renderToStaticMarkup(<PublicFooter />);
    expect(html).toContain(`href="${RESTOREASSIST_HOME}"`);
  });

  it('the footer links straight to the explainer video, not the page top', () => {
    const html = renderToStaticMarkup(<PublicFooter />);
    expect(html).toContain(`href="${RESTOREASSIST_EXPLAINER}"`);
  });

  it('the footer labels the explainer link in words, not icon-only', () => {
    const html = renderToStaticMarkup(<PublicFooter />);
    expect(html).toContain('Explainer videos');
  });

  it('the footer opens both RestoreAssist links in a new tab, safely', () => {
    const html = renderToStaticMarkup(<PublicFooter />);
    // Every anchor pointing at restoreassist.app must carry both tokens: a bare
    // target="_blank" hands the opened page a live window.opener back into
    // carsi.com.au.
    const anchors = html.match(/<a\b[^>]*href="https:\/\/restoreassist\.app[^"]*"[^>]*>/g) ?? [];
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    for (const anchor of anchors) {
      expect(anchor).toContain('target="_blank"');
      expect(anchor).toContain('rel="noopener noreferrer"');
    }
  });
});
