// Guard test for DECISIONS #46 (02/11/2026): the intro videos of six courses were unlinked
// because the old renders speak an unapproved "CEC-accredited" claim (commit a05b8093).
// Two Wave 2 content merges (#1481, #1485) put two of them back by copying the v1 draft
// catalogue over the seed entry. This test stops that a third time (GP-853).
//
// It fails when any of the six courses carries an intro video or captions URL, in the seed
// catalogue or in any course draft catalogue, unless that exact URL is in
// APPROVED_D46_INTRO_URLS. Add a URL there only for a re-rendered intro the founder has
// approved, citing the decision. The list is empty today.
//
// Run: node --test scripts/check-d46-intro-videos.test.mjs (part of npm run test:seed-guards).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const D46_SLUGS = [
  'category-3-sewage-black-water-remediation',
  'fire-smoke-damage-restoration-fundamentals',
  'trauma-crime-scene-decontamination-fundamentals',
  'assessing-indoor-environment-conditions',
  'structural-drying-fundamentals',
  'mould-remediation-fundamentals',
];

// Re-rendered, founder-approved intro URLs only. Each entry needs the approving decision.
export const APPROVED_D46_INTRO_URLS = new Set([]);

const URL_FIELDS = ['introVideoUrl', 'introCaptionsUrl'];

function coursesOf(json) {
  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.courses)) return json.courses;
  return [];
}

/** Returns one problem string per unapproved D46 intro URL or missing unlink marker. */
export function findD46Problems(json, label) {
  const problems = [];
  for (const course of coursesOf(json)) {
    if (!course || !D46_SLUGS.includes(course.slug)) continue;
    const meta = course.meta ?? {};
    let carriesUrl = false;
    for (const [where, obj] of [['meta', meta], ['course', course]]) {
      for (const field of URL_FIELDS) {
        const value = obj[field];
        if (value === undefined || value === null || value === '') continue;
        carriesUrl = true;
        if (!APPROVED_D46_INTRO_URLS.has(value)) {
          problems.push(`${label}: ${course.slug} ${where}.${field} is set (DECISIONS #46 unlinked it): ${value}`);
        }
      }
    }
    if (!carriesUrl && typeof meta.introVideoUnlinked !== 'string') {
      problems.push(`${label}: ${course.slug} has no meta.introVideoUnlinked marker (DECISIONS #46)`);
    }
  }
  return problems;
}

function catalogueFiles() {
  const files = [join(root, 'data/seed/courses-catalog.json')];
  const coursesDir = join(root, 'data/courses');
  for (const slug of readdirSync(coursesDir)) {
    let entries;
    try {
      entries = readdirSync(join(coursesDir, slug), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const file = join(coursesDir, slug, entry.name, 'courses-catalog.json');
      if (existsSync(file)) files.push(file);
    }
  }
  return files;
}

test('the seed catalogue holds all six DECISIONS #46 courses (positive control)', () => {
  const seed = JSON.parse(readFileSync(join(root, 'data/seed/courses-catalog.json'), 'utf8'));
  const slugs = new Set(coursesOf(seed).map((c) => c.slug));
  for (const slug of D46_SLUGS) assert.ok(slugs.has(slug), `seed is missing ${slug}`);
});

test('no DECISIONS #46 course carries an unapproved intro video in any catalogue', () => {
  const problems = [];
  for (const file of catalogueFiles()) {
    problems.push(...findD46Problems(JSON.parse(readFileSync(file, 'utf8')), relative(root, file)));
  }
  assert.deepEqual(problems, []);
});

test('the check fires on a planted URL in every field it reads', () => {
  const url = 'https://example.invalid/old-render.mp4';
  for (const where of ['meta', 'course']) {
    for (const field of URL_FIELDS) {
      const course = { slug: 'structural-drying-fundamentals', meta: { introVideoUnlinked: 'x' } };
      (where === 'meta' ? course.meta : course)[field] = url;
      const problems = findD46Problems({ courses: [course] }, 'fixture');
      assert.equal(problems.length, 1, `${where}.${field} not caught`);
    }
  }
});

test('the check fires on a missing unlink marker and ignores other courses', () => {
  assert.equal(findD46Problems({ courses: [{ slug: 'mould-remediation-fundamentals', meta: {} }] }, 'f').length, 1);
  assert.deepEqual(
    findD46Problems(
      { courses: [{ slug: 'carpet-cleaning-fundamentals', meta: { introVideoUrl: 'https://x.invalid/a.mp4' } }] },
      'f',
    ),
    [],
  );
});
