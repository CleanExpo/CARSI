import { describe, expect, it } from 'vitest';

import { classifyMarkdownPath, markdownAlternatePath, markdownFileRewrite } from './markdown-path';

describe('classifyMarkdownPath', () => {
  it('rewrites the pages an assistant is asked to read', () => {
    expect(classifyMarkdownPath('/')).toEqual({ kind: 'rewrite', pathname: '/md/home' });
    expect(classifyMarkdownPath('/courses')).toEqual({ kind: 'rewrite', pathname: '/md/courses' });
    expect(classifyMarkdownPath('/courses/Water-Damage')).toEqual({
      kind: 'rewrite',
      pathname: '/md/courses/water-damage',
    });
    expect(classifyMarkdownPath('/courses/water-damage/enrol')).toEqual({
      kind: 'rewrite',
      pathname: '/md/enrol/water-damage',
    });
    expect(classifyMarkdownPath('/pricing')).toEqual({ kind: 'rewrite', pathname: '/md/membership' });
    expect(classifyMarkdownPath('/subscribe')).toEqual({ kind: 'rewrite', pathname: '/md/membership' });
    expect(classifyMarkdownPath('/membership')).toEqual({ kind: 'rewrite', pathname: '/md/membership' });
    expect(classifyMarkdownPath('/membership/enrol')).toEqual({
      kind: 'rewrite',
      pathname: '/md/membership',
    });
    expect(classifyMarkdownPath('/iicrc-cec-courses')).toEqual({ kind: 'rewrite', pathname: '/md/cec' });
    expect(classifyMarkdownPath('/iicrc-cec-hours-online-australia')).toEqual({
      kind: 'rewrite',
      pathname: '/md/cec',
    });
  });

  it('leaves real pages, course files and the markdown routes themselves as HTML', () => {
    expect(classifyMarkdownPath('/contact')).toEqual({ kind: 'passthrough' });
    expect(classifyMarkdownPath('/courses/water-damage/payment-success')).toEqual({
      kind: 'passthrough',
    });
    expect(classifyMarkdownPath('/md/home')).toEqual({ kind: 'passthrough' });
    expect(classifyMarkdownPath('/mcp')).toEqual({ kind: 'passthrough' });
    expect(classifyMarkdownPath('/admin/courses')).toEqual({ kind: 'passthrough' });
  });

  it('serves a .md address as the same markdown document', () => {
    expect(markdownFileRewrite('/index.md')).toBe('/md/home');
    expect(markdownFileRewrite('/llms.md')).toBe('/md/home');
    expect(markdownFileRewrite('/pricing.md')).toBe('/md/membership');
    expect(markdownFileRewrite('/courses.md')).toBe('/md/courses');
    expect(markdownFileRewrite('/courses/Water-Damage.md')).toBe('/md/courses/water-damage');
    expect(markdownFileRewrite('/courses/water-damage/enrol.md')).toBe('/md/enrol/water-damage');
    expect(markdownFileRewrite('/.well-known/agent-skills/carsi-catalogue.md')).toBeNull();
    expect(markdownFileRewrite('/carsi-ai-citation-pack.md')).toBeNull();
    expect(markdownAlternatePath('/')).toBe('/index.md');
    expect(markdownAlternatePath('/pricing')).toBe('/pricing.md');
    expect(markdownAlternatePath('/contact')).toBeNull();
  });

  it('treats an unknown path as a markdown 404', () => {
    expect(classifyMarkdownPath('/__ora-404-probe-b3ug025l')).toEqual({
      kind: 'not-found',
      path: '/__ora-404-probe-b3ug025l',
    });
  });
});
