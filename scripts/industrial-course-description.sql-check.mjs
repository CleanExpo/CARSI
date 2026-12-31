// Proves db/ops/write/35 and its undo, 36, on an embedded Postgres before either reaches carsi-db.
// Run: node scripts/industrial-course-description.sql-check.mjs  (exits 1 on any failed expectation)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const SLUG = 'introduction-to-drying-industrial-and-manufacturing-sites';
const fix = readFileSync('db/ops/write/35-industrial-course-description.sql', 'utf8');
const undo = readFileSync('db/ops/write/36-revert-industrial-course-description.sql', 'utf8');
const [NEW, OLD] = [...fix.matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map((m) => m[1]);
const catalogue = JSON.parse(readFileSync('data/seed/courses-catalog.json', 'utf8'));
const seeded = (Array.isArray(catalogue) ? catalogue : catalogue.courses).find(
  (c) => c.slug === SLUG
);

let failed = 0;
const expect = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    ok ? `PASS ${label}` : `FAIL ${label}: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`
  );
};
const run = async (db, sql) => {
  try {
    await db.exec(sql);
    return 'ran';
  } catch (e) {
    return String(e.message).startsWith('Stopped:') ? 'stopped' : `error: ${e.message}`;
  }
};
/** The course beside another course that holds the same description. */
async function build({ slug = SLUG, description = OLD } = {}) {
  const db = new PGlite();
  await db.exec(`CREATE TABLE lms_courses (slug text primary key, title text, description text,
    status text, price_aud numeric, is_free boolean, updated_at timestamptz default '2026-01-01')`);
  for (const [s, d] of [
    [slug, description],
    ['another-course', OLD],
  ]) {
    await db.query(`INSERT INTO lms_courses VALUES ($1, 'Title', $2, 'published', 0, true)`, [
      s,
      d,
    ]);
  }
  return db;
}
const rows = async (db) =>
  (await db.query('SELECT * FROM lms_courses ORDER BY slug DESC')).rows.map((r) => ({ ...r }));
/** The same rows with only this course's description and updated date taken from `after`. */
const withDescription = (before, after, description) =>
  before.map((r) =>
    r.slug === SLUG
      ? { ...r, description, updated_at: after.find((a) => a.slug === SLUG).updated_at }
      : r
  );

expect('the catalogue holds the new description', seeded.description, NEW);
expect(
  'no healthcare wording is left in it',
  /healthcare|pharmaceutical|hospital|patient|drug trial|tablet compression/i.test(NEW),
  false
);

const db = await build();
const before = await rows(db);
expect('35 runs', await run(db, fix), 'ran');
const after = await rows(db);
expect('35 changes only this description', after, withDescription(before, after, NEW));
expect('35 twice stops', await run(db, fix), 'stopped');
expect('35 twice saved nothing', await rows(db), after);
expect('36 runs', await run(db, undo), 'ran');
const undone = await rows(db);
expect('36 puts the earlier description back', undone, withDescription(before, undone, OLD));
expect('36 twice stops', await run(db, undo), 'stopped');

for (const [label, options] of [
  ['the course is missing', { slug: 'renamed-course' }],
  ['the description was edited', { description: `${OLD} Edited.` }],
  ['there is no description', { description: null }],
]) {
  const d = await build(options);
  const was = await rows(d);
  expect(`35 stops when ${label}`, await run(d, fix), 'stopped');
  expect(`35 saved nothing when ${label}`, await rows(d), was);
}

process.exit(failed ? 1 : 0);
