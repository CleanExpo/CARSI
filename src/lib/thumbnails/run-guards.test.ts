import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  PreviewPathRegistry,
  assertSafeSlugs,
  exitCodeFor,
  parseLimit,
  parsePositiveIntEnv,
  selectQueue,
  validateBriefSet,
} from './run-guards';

describe('parseLimit (--limit must be an integer 1..25)', () => {
  it('returns Infinity when no limit is given', () => {
    expect(parseLimit(undefined)).toBe(Infinity);
  });
  it.each(['1', '10', '25'])('accepts %s', (raw) => {
    expect(parseLimit(raw)).toBe(Number(raw));
  });
  it.each(['-1', '0', '1.5', '26', '1e1', '', ' 3', 'abc', '0x10', '999999999999999999999'])(
    'refuses %j',
    (raw) => {
      expect(() => parseLimit(raw)).toThrow(/--limit/);
    }
  );
});

describe('parsePositiveIntEnv (THUMBNAIL_MAX_GENERATIONS)', () => {
  it('uses the default when unset', () => expect(parsePositiveIntEnv(undefined, 25, 'X')).toBe(25));
  it('accepts a positive integer', () => expect(parsePositiveIntEnv('40', 25, 'X')).toBe(40));
  it.each(['NaN', '-3', '0', '2.5', 'abc', ''])('refuses %j (NaN would disable the cap)', (raw) => {
    expect(() => parsePositiveIntEnv(raw, 25, 'THUMBNAIL_MAX_GENERATIONS')).toThrow(
      /THUMBNAIL_MAX_GENERATIONS/
    );
  });
});

describe('exitCodeFor (any generation failure is non-zero, in every mode)', () => {
  it('is 0 only when every image succeeded', () => expect(exitCodeFor(3, 3)).toBe(0));
  it('is 1 when some failed', () => expect(exitCodeFor(2, 3)).toBe(1));
  it('is 1 when all failed', () => expect(exitCodeFor(0, 3)).toBe(1));
});

describe('assertSafeSlugs (one owner for slug rules, applied before any generation)', () => {
  it('accepts catalogue-style slugs', () => {
    expect(() => assertSafeSlugs([{ slug: 'water-damage-101' }, { slug: 'a' }])).not.toThrow();
  });
  it.each(['../outside', 'a/b', 'a\\b', '..', '.', 'UPPER', 'has space', 'x.png', '', 'a\u0000b'])(
    'refuses slug %j',
    (slug) => {
      expect(() => assertSafeSlugs([{ slug }])).toThrow(/slug/i);
    }
  );
  it('refuses duplicate slugs', () => {
    expect(() => assertSafeSlugs([{ slug: 'same' }, { slug: 'same' }])).toThrow(/duplicate/i);
  });
});

describe('validateBriefSet + selectQueue (validation owns the WHOLE set before any filter or slice)', () => {
  const brief = (slug: string) => ({ slug, complete: true });
  const many = (n: number) => Array.from({ length: n }, (_, i) => brief(`course-${i + 1}`));
  const opts = {
    onlySlug: undefined as string | undefined,
    done: new Set<string>(),
    force: false,
    noUpload: false,
    limit: 25,
    isComplete: (b: { complete: boolean }) => b.complete,
  };

  it('refuses an unsafe slug at position 26 even with --limit=25 (the slice would have dropped it)', () => {
    const set = [...many(25), brief('../outside')];
    expect(() => selectQueue(validateBriefSet(set), opts)).toThrow(/slug/i);
  });
  it('refuses a duplicate whose second copy is at position 26 with --limit=25', () => {
    const set = [...many(25), brief('course-1')];
    expect(() => selectQueue(validateBriefSet(set), opts)).toThrow(/duplicate/i);
  });
  it('refuses a bad slug that --slug= and done-filtering would otherwise skip', () => {
    const set = [brief('good'), brief('Bad Slug')];
    expect(() => validateBriefSet(set)).toThrow(/slug/i);
  });
  it('then selects normally: only-slug, done, limit', () => {
    const v = validateBriefSet(many(30));
    expect(selectQueue(v, opts).queue).toHaveLength(25);
    expect(selectQueue(v, { ...opts, onlySlug: 'course-3' }).queue.map((b) => b.slug)).toEqual(['course-3']);
    expect(selectQueue(v, { ...opts, done: new Set(['course-1']), limit: 2 }).queue.map((b) => b.slug)).toEqual([
      'course-2',
      'course-3',
    ]);
    expect(selectQueue(v, { ...opts, noUpload: true, done: new Set(['course-1']), limit: 1 }).queue[0]!.slug).toBe(
      'course-1'
    );
  });
  it('reports incomplete briefs and does not queue them', () => {
    const v = validateBriefSet([brief('a'), { slug: 'b', complete: false }]);
    const r = selectQueue(v, opts);
    expect(r.queue.map((b) => b.slug)).toEqual(['a']);
    expect(r.incomplete.map((b) => b.slug)).toEqual(['b']);
  });
});

describe('PreviewPathRegistry (every write path is confined to out-dir)', () => {
  const out = resolve('/tmp/previews');
  it('returns a path inside out-dir', () => {
    const reg = new PreviewPathRegistry(out);
    expect(reg.pathFor('good-slug', 'png')).toBe(join(out, 'good-slug.png'));
  });
  it('refuses a traversing slug even if it slipped past slug validation', () => {
    const reg = new PreviewPathRegistry(out);
    expect(() => reg.pathFor('../outside', 'png')).toThrow(/slug|outside/i);
  });
  it('refuses a second path for the same slug', () => {
    const reg = new PreviewPathRegistry(out);
    reg.pathFor('dup', 'png');
    expect(() => reg.pathFor('dup', 'webp')).toThrow(/duplicate/i);
  });
});
