// Proves db/ops/write/08 and 09 (PPE wording) on an embedded Postgres before they reach carsi-db.
// Run: node scripts/ppe-wording-corrections.sql-check.mjs  (exits 1 on any failed expectation)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const LESSONS = {
  1: '43f53d14-9c32-42aa-836f-f5faf4cf4752',
  2: '43f53d14-9c32-42aa-836f-f5faf4cf4752',
  3: '43f53d14-9c32-42aa-836f-f5faf4cf4752',
  4: '43f53d14-9c32-42aa-836f-f5faf4cf4752',
  6: '64e7f3e5-a120-4042-9d59-56e9ea5cec91',
  7: '7ecbe325-8258-4e04-86a7-bec0edfe5066',
  8: 'c0457674-408f-4594-89d5-8079f2beaffe',
  9: 'add62c68-73e6-44d2-ac95-c739da3bfd69',
  10: 'add62c68-73e6-44d2-ac95-c739da3bfd69',
};
const PPE = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const UNRELATED = '00000000-0000-4000-8000-000000000000';

const fwd = readFileSync('db/ops/write/08-ppe-wording-corrections.sql', 'utf8');
const back = readFileSync('db/ops/write/09-revert-ppe-wording-corrections.sql', 'utf8');
const passages = (sql) =>
  [
    ...sql.matchAll(
      /\(\s*(\d+)\s*,\s*'([0-9a-f-]{36})'::uuid\s*,\s*\$t\$([\s\S]*?)\$t\$\s*,\s*\$t\$([\s\S]*?)\$t\$\s*\)/g
    ),
  ].map(([, row, lesson, from, to]) => ({ row: Number(row), lesson, from, to }));
const rows = passages(fwd);
const undo = passages(back);

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`}`
  );
};

const lessons = [...new Set(Object.values(LESSONS))];
const body = (id, side) =>
  `<p>Start.</p>${rows
    .filter((r) => r.lesson === id)
    .map((r) => `<p>Before ${r[side]} after.</p>`)
    .join('')}<p>End.</p>`;

/** A fresh database holding the PPE course, another course and an unrelated lesson. */
async function seed(side = 'from') {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid references lms_modules, title text, content_body text);
    INSERT INTO lms_courses VALUES ('${PPE}', 'introduction-to-using-personal-protective-equipment'), ('${OTHER}', 'another-course');
    INSERT INTO lms_modules VALUES ('${PPE}', '${PPE}'), ('${OTHER}', '${OTHER}');`);
  const add = (id, module, text) =>
    db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3, $4)', [id, module, `Title ${id}`, text]);
  for (const id of lessons) await add(id, PPE, body(id, side));
  await add(UNRELATED, OTHER, rows[0].from);
  return db;
}
/** Every row of every table, so a change anywhere shows. */
const snapshot = async (db) =>
  JSON.stringify([
    (await db.query('SELECT * FROM lms_courses ORDER BY id')).rows,
    (await db.query('SELECT * FROM lms_modules ORDER BY id')).rows,
    (await db.query('SELECT * FROM lms_lessons ORDER BY id')).rows,
  ]);
const run = (db, sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

expect(
  '08 names the ten reviewed passages and their lessons',
  rows.map((r) => [r.row, r.lesson]),
  [1, 2, 3, 4, 6, 7, 8, 8, 9, 10].map((n) => [n, LESSONS[n]])
);
expect(
  '09 is the exact inverse of 08',
  undo,
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);

// The course editor locks the course, then its lessons. The same order here means a save made at
// the same moment cannot put the old wording back.
for (const [name, sql] of [
  ['08', fwd],
  ['09', back],
]) {
  const course = sql.search(/PERFORM 1 FROM lms_courses[^;]*FOR UPDATE;/);
  expect(
    `${name} locks the course before any lesson`,
    course > 0 && course < sql.indexOf('FOR UPDATE OF l')
  );
}

const before = await snapshot(await seed('from'));
const after = await snapshot(await seed('to'));

const db = await seed();
expect('08 runs', await run(db, fwd), 'ran');
expect('08 changes its ten passages and nothing else', (await snapshot(db)) === after);
expect('08 a second time stops', await run(db, fwd), 'stopped');
expect('the second run saved nothing', (await snapshot(db)) === after);
expect('09 runs', await run(db, back), 'ran');
expect('09 restores everything exactly', (await snapshot(db)) === before);
expect('09 a second time stops', await run(db, back), 'stopped');
expect('the second undo saved nothing', (await snapshot(db)) === before);

// Each state below must stop the run and leave every row as it was.
const last = rows.at(-1);
const refuses = async (label, sql, side, change, params) => {
  const target = await seed(side);
  await target.query(change, params);
  const start = await snapshot(target);
  expect(label, [await run(target, sql), (await snapshot(target)) === start], ['stopped', true]);
};
const setBody = 'UPDATE lms_lessons SET content_body = $2 WHERE id = $1';
for (const [name, sql, side, from, to] of [
  ['08', fwd, 'from', last.from, last.to],
  ['09', back, 'to', last.to, last.from],
]) {
  const text = body(last.lesson, side);
  const states = {
    'an edited lesson': '<p>Edited since.</p>',
    'old and new wording together': `${text}<p>${to}</p>`,
    'the passage twice': `${text}<p>${from}</p>`,
    'the replacement twice': `${text.replace(from, to)}<p>${to}</p>`,
    'one passage already changed': text.replace(from, to),
  };
  for (const [state, value] of Object.entries(states))
    await refuses(`${name} stops on ${state}`, sql, side, setBody, [last.lesson, value]);
  await refuses(
    `${name} stops when a lesson belongs to another course`,
    sql,
    side,
    'UPDATE lms_lessons SET module_id = $2 WHERE id = $1',
    [last.lesson, OTHER]
  );
  await refuses(
    `${name} stops when a lesson is missing`,
    sql,
    side,
    'DELETE FROM lms_lessons WHERE id = $1',
    [last.lesson]
  );
}

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
