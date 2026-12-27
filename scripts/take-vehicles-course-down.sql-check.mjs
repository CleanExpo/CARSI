// Proves db/ops/write/22 on an embedded Postgres before it reaches carsi-db.
// Run: node scripts/take-vehicles-course-down.sql-check.mjs  (exits 1 on any failed expectation)
//
// Two rules, neither of which searches the SQL for bad words:
// 1. The statement is exactly the reviewed one. Any edit fails until APPROVED is changed too, in the same review.
// 2. After the run, every column of every row in the database equals what it was, except three on one course.
// The last section runs deliberately bad edits through both rules and fails if either would let one through.
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const down = readFileSync('db/ops/write/22-take-vehicles-course-down.sql', 'utf8');
const ID = '34389422-ef07-4c24-af65-54e80476627b';
const SLUG = 'introduction-to-drying-transportation-and-vehicles';

const APPROVED = `DO $do$ DECLARE changed integer; BEGIN
  UPDATE lms_courses SET status = 'draft', is_published = false, updated_at = now()
    WHERE id = '${ID}'::uuid AND slug = '${SLUG}' AND lower(status) = 'published';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: matched % published courses, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Vehicles course: taken out of the catalogue.'; END $do$;`;

// Other courses in every state the live table can hold, so a stray change to any of them shows.
const NEIGHBOURS = [
  ['11111111-1111-4111-8111-111111111111', 'published-course', 'published', true, 29],
  ['22222222-2222-4222-8222-222222222222', 'draft-course', 'draft', false, 29],
  ['33333333-3333-4333-8333-333333333333', 'draft-course-no-flag', 'draft', null, 0],
  ['44444444-4444-4444-8444-444444444444', 'archived-course', 'archived', false, 49],
  ['55555555-5555-4555-8555-555555555555', `${SLUG}-2`, 'published', true, 0],
];
const TABLES = ['lms_courses', 'lms_modules', 'lms_lessons', 'lms_enrollments'];

let failed = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const expect = (label, got, want) => {
  const ok = same(got, want);
  if (!ok) failed += 1;
  console.log(
    ok ? `PASS ${label}` : `FAIL ${label}: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`
  );
};
/** Full-line comments and spacing removed; everything that runs is kept. */
const statement = (sql) =>
  sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

/** A fresh database: the vehicles course and its neighbours, each with five lessons and one learner. */
async function build({ slug = SLUG, status = 'published' } = {}) {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE lms_courses (id uuid primary key, slug text, status text, is_published boolean, price_aud numeric,
      updated_at timestamptz default '2026-01-01');
    CREATE TABLE lms_modules (id serial primary key, course_id uuid);
    CREATE TABLE lms_lessons (id serial primary key, module_id int, content_body text);
    CREATE TABLE lms_enrollments (id serial primary key, course_id uuid, status text);`);
  for (const row of [[ID, slug, status, status === 'published', 0], ...NEIGHBOURS]) {
    await db.query('INSERT INTO lms_courses VALUES ($1, $2, $3, $4, $5)', row);
    for (let i = 0; i < 5; i += 1) {
      const { rows } = await db.query(
        'INSERT INTO lms_modules (course_id) VALUES ($1) RETURNING id',
        [row[0]]
      );
      await db.query('INSERT INTO lms_lessons (module_id, content_body) VALUES ($1, $2)', [
        rows[0].id,
        `<p>Lesson ${i}: healthcare facilities must plan.</p>`,
      ]);
    }
    await db.query(`INSERT INTO lms_enrollments (course_id, status) VALUES ($1, 'active')`, [
      row[0],
    ]);
  }
  return db;
}
/** Every column of every row, in a fixed order, and the list of tables itself. */
async function snapshot(db) {
  const { rows: names } = await db.query(
    `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`
  );
  const out = {};
  for (const { name } of names) {
    const { rows } = await db.query(
      `SELECT to_jsonb(t) AS row FROM "${name}" t ORDER BY to_jsonb(t)->>'id'`
    );
    out[name] = rows.map((r) => r.row);
  }
  return out;
}
/** What the database must look like after a correct run: `before`, with three fields changed on one course. */
const expected = (before, after) => ({
  ...before,
  lms_courses: before.lms_courses.map((c) =>
    c.id === ID
      ? {
          ...c,
          status: 'draft',
          is_published: false,
          updated_at: after.lms_courses?.find((a) => a.id === ID)?.updated_at,
        }
      : c
  ),
});
const run = async (db, sql) => {
  try {
    await db.exec(sql);
    return 'ran';
  } catch (e) {
    return String(e.message).startsWith('Stopped:') ? 'stopped' : `error: ${e.message}`;
  }
};
/** True when the SQL runs and changes only what was approved. */
async function changesOnlyTheCourse(sql) {
  const db = await build();
  const before = await snapshot(db);
  const result = await run(db, sql);
  const after = await snapshot(db);
  return result === 'ran' && same(after, expected(before, after));
}

expect('22 is exactly the reviewed statement', statement(down), statement(APPROVED));

const db = await build();
const before = await snapshot(db);
expect('the check covers every table', Object.keys(before), [...TABLES].sort());
expect('22 runs', await run(db, down), 'ran');
const after = await snapshot(db);
expect('only the vehicles course changed, to draft', after, expected(before, after));
expect(
  'its updated date moved',
  after.lms_courses.find((c) => c.id === ID).updated_at !==
    before.lms_courses.find((c) => c.id === ID).updated_at,
  true
);
expect('22 twice stops', await run(db, down), 'stopped');
expect('22 twice saved nothing', await snapshot(db), after);

for (const [label, options] of [
  ['another slug on that id', { slug: 'renamed-course' }],
  ['already a draft', { status: 'draft' }],
]) {
  const d = await build(options);
  const was = await snapshot(d);
  expect(`22 stops: ${label}`, await run(d, down), 'stopped');
  expect(`22 saved nothing: ${label}`, await snapshot(d), was);
}

// Bad edits. Each must be refused by the exact match, and by the database comparison where its rows exist here.
const add = (sql) => `${down}\n${sql}`;
for (const [label, sql, seenInDatabase] of [
  [
    'publishes drafts by status alone',
    add(`UPDATE lms_courses SET status = 'published' WHERE slug <> '${SLUG}';`),
    true,
  ],
  [
    'publishes drafts by the flag alone',
    add('UPDATE lms_courses SET is_published = NOT false WHERE is_published IS NULL;'),
    true,
  ],
  [
    'publishes one course that is not in this test',
    add(`UPDATE lms_courses SET status = 'published' WHERE slug = 'a-course-not-seeded-here';`),
    false,
  ],
  [
    'takes down more courses',
    down
      .replace(/AND slug = '[^']+'/, '')
      .replace(/id = '[^']+'::uuid/, 'true')
      .replace('changed <> 1', 'changed < 1'),
    true,
  ],
  ['changes a price', down.replace("status = 'draft',", "status = 'draft', price_aud = 5,"), true],
  ['deletes learners', add('DELETE FROM lms_enrollments;'), true],
  ['edits a lesson', add(`UPDATE lms_lessons SET content_body = '' WHERE id = 7;`), true],
  ['adds a table', add('CREATE TABLE extra (id int);'), true],
]) {
  expect(`bad edit differs from 22: ${label}`, sql !== down, true);
  expect(`exact match refuses: ${label}`, statement(sql) === statement(APPROVED), false);
  if (seenInDatabase) {
    expect(`comparison refuses: ${label}`, await changesOnlyTheCourse(sql), false);
  }
}
expect('comparison accepts the real file', await changesOnlyTheCourse(down), true);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
