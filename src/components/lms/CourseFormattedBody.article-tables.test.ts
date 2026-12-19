import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The lesson player renders course HTML with layout="article" (CourseFormattedBody), which does not
 * use the Tailwind prose plugin. Without rules in app/globals.css, a lesson <table> renders as
 * unspaced text ("09:2025 75" for 09:20 | 25 | 75) and a <figcaption> sits flush against its
 * diagram. Found in the GP-809 walkthrough, 09/12/2026; 42 lessons in other courses use tables.
 * These tests pin the rules the stylesheet ships.
 */
const css = readFileSync(new URL('../../../app/globals.css', import.meta.url), 'utf8');

/** Body of the first rule whose selector list is exactly `selector`, or null. */
function ruleBody(source: string, selector: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(source);
  return m ? m[2] : null;
}

describe('course article tables and figures', () => {
  it('gives article tables a scrolling block with collapsed borders', () => {
    const body = ruleBody(css, '.course-article-body table');
    expect(body).not.toBeNull();
    expect(body).toMatch(/overflow-x:\s*auto/);
    expect(body).toMatch(/border-collapse:\s*collapse/);
    expect(body).toMatch(/max-width:\s*100%/);
  });

  it('pads and borders every header and data cell', () => {
    const body = ruleBody(css, '.course-article-body :is(th, td)');
    expect(body).not.toBeNull();
    expect(body).toMatch(/padding:\s*\S/);
    expect(body).toMatch(/border:\s*1px solid/);
  });

  it('separates a figure caption from its diagram', () => {
    const body = ruleBody(css, '.course-article-body figcaption');
    expect(body).not.toBeNull();
    expect(body).toMatch(/margin-top:\s*\S/);
  });

  it('uses light-theme cell borders in the learner lesson player', () => {
    const body = ruleBody(css, '.course-article-body--light :is(th, td)');
    expect(body).not.toBeNull();
    expect(body).toMatch(/border-color:\s*#/);
  });

  it('cannot pass on a stylesheet without the rules (positive control)', () => {
    const stripped = css.replace(/\.course-article-body(--light)? (table|:is\(th, td\)|figcaption)\s*\{[^}]*\}/g, '');
    expect(ruleBody(stripped, '.course-article-body table')).toBeNull();
    expect(ruleBody(stripped, '.course-article-body :is(th, td)')).toBeNull();
    expect(ruleBody(stripped, '.course-article-body figcaption')).toBeNull();
  });
});
