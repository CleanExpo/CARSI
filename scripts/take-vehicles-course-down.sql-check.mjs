// Proves db/ops/write/22 and 23 on an embedded Postgres before they reach carsi-db.
// Run: node scripts/take-vehicles-course-down.sql-check.mjs  (exits 1 on any failed expectation)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const down = readFileSync('db/ops/write/22-take-vehicles-course-down.sql', 'utf8');
const undo = readFileSync('db/ops/write/23-revert-take-vehicles-course-down.sql', 'utf8');
const ID = '34389422-ef07-4c24-af65-54e80476627b';
const SLUG = 'introduction-to-drying-transportation-and-vehicles';
const OTHER = '11111111-1111-4111-8111-111111111111';

let failed = 0;
const expect = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${label}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`
  );
};

/** A fresh database: the vehicles course with its five old lessons and one learner, plus a second course. */
async function build({ slug = SLUG, status = 'published' } = {}) {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE lms_courses (id uuid primary key, slug text, status text, is_published boolean, price_aud numeric,
      updated_at timestamptz default '2026-01-01');
    CREATE TABLE lms_modules (id serial primary key, course_id uuid);
    CREATE TABLE lms_lessons (id serial primary key, module_id int, content_body text);
    CREATE TABLE lms_enrollments (id serial primary key, course_id uuid, status text);`);
  await db.query('INSERT INTO lms_courses VALUES ($1, $2, $3, true, 0), ($4, $5, $6, true, 29)', [
    ID,
    slug,
    status,
    OTHER,
    'other-course',
    'published',
  ]);
  for (const course of [ID, OTHER]) {
    for (let i = 0; i < 5; i += 1) {
      const { rows } = await db.query(
        'INSERT INTO lms_modules (course_id) VALUES ($1) RETURNING id',
        [course]
      );
      await db.query('INSERT INTO lms_lessons (module_id, content_body) VALUES ($1, $2)', [
        rows[0].id,
        `<p>Lesson ${i}: healthcare facilities must plan.</p>`,
      ]);
    }
  }
  await db.query(`INSERT INTO lms_enrollments (course_id, status) VALUES ($1, 'active')`, [ID]);
  return db;
}
const all = async (db) => {
  const rows = async (sql) => (await db.query(sql)).rows;
  return {
    course: await rows(
      `SELECT status, is_published, price_aud::text AS price FROM lms_courses WHERE id = '${ID}'`
    ),
    other: await rows(
      `SELECT status, is_published, updated_at::text AS at FROM lms_courses WHERE id = '${OTHER}'`
    ),
    lessons: await rows('SELECT id, content_body FROM lms_lessons ORDER BY id'),
    learners: await rows('SELECT * FROM lms_enrollments'),
  };
};
const run = async (db, sql) => {
  try {
    await db.exec(sql);
    return 'ran';
  } catch (e) {
    return String(e.message).startsWith('Stopped:') ? 'stopped' : `error: ${e.message}`;
  }
};

const db = await build();
const before = await all(db);
expect('22 runs', await run(db, down), 'ran');
const after = await all(db);
expect('course is a draft, price unchanged', after.course, [
  { status: 'draft', is_published: false, price: '0' },
]);
expect('other course untouched', after.other, before.other);
expect('lessons untouched', after.lessons, before.lessons);
expect('learner enrolment untouched', after.learners, before.learners);
expect('22 twice stops', await run(db, down), 'stopped');
expect('22 twice saved nothing', await all(db), after);
expect('23 runs', await run(db, undo), 'ran');
expect('23 puts everything back', await all(db), before);
expect('23 twice stops', await run(db, undo), 'stopped');

for (const [label, options] of [
  ['another slug on that id', { slug: 'renamed-course' }],
  ['already a draft', { status: 'draft' }],
]) {
  const d = await build(options);
  const was = await all(d);
  expect(`22 stops: ${label}`, await run(d, down), 'stopped');
  expect(`22 saved nothing: ${label}`, await all(d), was);
}

const rewritten = await build();
await run(rewritten, down);
await rewritten.exec(`UPDATE lms_lessons SET content_body = '<p>Vehicles.</p>' WHERE id = 1`);
const was = await all(rewritten);
expect('23 stops once a lesson is rewritten', await run(rewritten, undo), 'stopped');
expect('23 saved nothing', await all(rewritten), was);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
