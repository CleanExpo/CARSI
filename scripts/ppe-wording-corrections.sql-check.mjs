// Proves db/ops/write/08 and 09 (PPE wording) on an embedded Postgres before they reach carsi-db.
// Run: node scripts/ppe-wording-corrections.sql-check.mjs  (exits 1 on any failed expectation)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const fwd = readFileSync('db/ops/write/08-ppe-wording-corrections.sql', 'utf8');
const back = readFileSync('db/ops/write/09-revert-ppe-wording-corrections.sql', 'utf8');
const rows = [
  ...fwd.matchAll(
    /\((\d+), '([0-9a-f-]{36})'::uuid,\s+\$t\$([\s\S]*?)\$t\$,\s+\$t\$([\s\S]*?)\$t\$\)/g
  ),
].map(([, row, lesson, oldText, newText]) => ({ row, lesson, oldText, newText }));

const db = new PGlite();
let failed = 0;
const expect = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${label}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`
  );
};
const fails = (sql) =>
  db.exec(sql).then(
    () => null,
    (e) => String(e.message)
  );

const lessons = [...new Set(rows.map((r) => r.lesson))];
const original = (id) =>
  `<p>Start.</p>${rows
    .filter((r) => r.lesson === id)
    .map((r) => `<p>Before ${r.oldText} after.</p>`)
    .join('')}<p>End.</p>`;
const corrected = (id) =>
  `<p>Start.</p>${rows
    .filter((r) => r.lesson === id)
    .map((r) => `<p>Before ${r.newText} after.</p>`)
    .join('')}<p>End.</p>`;

await db.exec('CREATE TABLE lms_lessons (id uuid primary key, title text, content_body text)');
for (const id of lessons)
  await db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3)', [id, 'keep', original(id)]);
const other = '00000000-0000-4000-8000-000000000000';
await db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3)', [other, 'keep', rows[0].oldText]);

const matches = async (want) => {
  const { rows: got } = await db.query('SELECT id, content_body FROM lms_lessons WHERE id <> $1', [
    other,
  ]);
  return got.every((r) => r.content_body === want(r.id));
};

expect('passages in the file', rows.length, 10);
expect('lessons in the file', lessons.length, 5);
expect('08 runs', await fails(fwd), null);
expect('08 changes only its passages', await matches(corrected), true);
expect('08 twice is harmless', [await fails(fwd), await matches(corrected)], [null, true]);
expect(
  '09 restores every lesson exactly',
  [await fails(back), await matches(original)],
  [null, true]
);

const { rows: kept } = await db.query(
  "SELECT count(*)::int AS n FROM lms_lessons WHERE title = 'keep'"
);
const { rows: untouched } = await db.query('SELECT content_body FROM lms_lessons WHERE id = $1', [
  other,
]);
expect('titles kept', kept[0].n, 6);
expect('unrelated lesson untouched', untouched[0].content_body === rows[0].oldText, true);

// The last lesson was edited by an admin: the run must stop and leave the earlier ones alone.
const last = rows.at(-1);
await db.query('UPDATE lms_lessons SET content_body = $2 WHERE id = $1', [
  last.lesson,
  '<p>Edited since.</p>',
]);
expect(
  'changed lesson stops the run',
  /Stopped: row \d+ found its passage 0 times/.test((await fails(fwd)) ?? ''),
  true
);
const { rows: first } = await db.query('SELECT content_body FROM lms_lessons WHERE id = $1', [
  rows[0].lesson,
]);
expect('stopped run saved nothing', first[0].content_body === original(rows[0].lesson), true);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
