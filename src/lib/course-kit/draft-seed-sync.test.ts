/**
 * GP-853 / GP-862 item 7: for a course whose PR says "the v1-draft staging copy is kept identical to
 * the seed", the copy the app loads (data/seed) must match the draft copy. Round 2 of the #1480
 * pairing found seven lessons fixed in the draft catalogue only, while the quiz and assessment were
 * changed in data/seed, so a seeded course would have taught the old lessons against the new quiz.
 *
 * Only courses listed in SYNCED are checked. Other draft folders still differ from the seed on
 * purpose (staging work, older duration figures), so an estate-wide check would fail on day one.
 * Add a course here when its PR promises the copies are identical.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..', '..');
const SEED_DIR = join(ROOT, 'data', 'seed');
const SYNCED = ['fire-smoke-damage-restoration-fundamentals'];

type Course = { slug?: string };
const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
const catalogEntry = (path: string, slug: string): Course | undefined =>
  (readJson(path) as { courses: Course[] }).courses.find((c) => c.slug === slug);

describe.each(SYNCED)('draft and seed copies of %s', (slug) => {
  const draftDir = join(ROOT, 'data', 'courses', slug, 'v1-draft');

  it('has a draft folder and a seed catalogue entry to compare', () => {
    expect(existsSync(draftDir)).toBe(true);
    expect(catalogEntry(join(SEED_DIR, 'courses-catalog.json'), slug)).toBeDefined();
  });

  it('catalogue entry (lessons, meta, duration) is identical', () => {
    const draft = catalogEntry(join(draftDir, 'courses-catalog.json'), slug);
    const seed = catalogEntry(join(SEED_DIR, 'courses-catalog.json'), slug);
    expect(draft).toBeDefined();
    expect(seed).toEqual(draft);
  });

  it.each(['quiz', 'assessment'])('%s file is identical', (kind) => {
    const name = `${slug}-${kind}.json`;
    expect(readJson(join(SEED_DIR, name))).toEqual(readJson(join(draftDir, name)));
  });
});
