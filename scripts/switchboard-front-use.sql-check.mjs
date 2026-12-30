// Proves db/ops/write/29 and 30 (using the front of a switchboard) on an embedded Postgres before they reach
// carsi-db. Run: node scripts/switchboard-front-use.sql-check.mjs  (exits 1 on any failure)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const read = (name) => readFileSync(`db/ops/write/${name}.sql`, 'utf8');
const go = read('29-switchboard-front-use');
const undo = read('30-revert-switchboard-front-use');

// Written out here, not read from the SQL: each passage, its course, and the earlier file whose wording it replaces.
const TARGETS = {
  SB1: ['water-damage-restoration-fundamentals', '16-switchboard-safety-wording'],
  SB2: [
    'air-movers-for-professional-restoration-specs-selection-on-site-assessment',
    '18-lesson-safety-corrections-set-3',
  ],
  SB3: ['water-damage-essentials', '18-lesson-safety-corrections-set-3'],
  SB4: ['introduction-to-water-extraction-methods', '18-lesson-safety-corrections-set-3'],
  SB5: [
    'introduction-to-drying-educational-and-institutional-sites',
    '20-lesson-safety-corrections-set-4',
  ],
};

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)}`}`);
};

const passages = (sql) =>
  [
    ...sql.matchAll(
      /\('(SB\d)', '([a-z0-9-]+)',\s*\$t\$([\s\S]*?)\$t\$,\s*\$t\$([\s\S]*?)\$t\$\)/g
    ),
  ].map(([, ref, slug, from, to]) => ({ ref, slug, from, to }));
const rows = passages(go);
expect(
  '29 names the approved passages and their courses',
  rows.map((r) => [r.ref, r.slug]),
  Object.entries(TARGETS).map(([ref, [slug]]) => [ref, slug])
);
expect(
  '30 is the exact inverse of 29',
  passages(undo),
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);

// The lesson each passage sits in, as the earlier file leaves it.
const lesson = (r) =>
  [...read(TARGETS[r.ref][1]).matchAll(/\$t\$([\s\S]*?)\$t\$/g)]
    .map((m) => m[1])
    .find((text) => text.includes(r.from));
for (const r of rows) expect(`${r.ref} replaces wording that an earlier file adds`, !!lesson(r));
expect(
  'every passage keeps the safety panel on and the electrician rule',
  rows.every((r) => /safety panel/.test(r.to) && /licensed electrician/.test(r.to))
);
expect(
  'the approved wording is unchanged',
  createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 16),
  'f63c730d24a9fceb'
);

const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const db = new PGlite();
async function seed() {
  await db.exec(`
    DROP TABLE IF EXISTS lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid, content_body text);`);
  const all = [...rows, { slug: 'another-course' }];
  for (const [i, r] of all.entries()) {
    await db.query('INSERT INTO lms_courses VALUES ($1, $2)', [uuid(i), r.slug]);
    await db.query('INSERT INTO lms_modules VALUES ($1, $2)', [uuid(100 + i), uuid(i)]);
    const text = r.ref ? lesson(r) : lesson(rows[0]);
    for (const [k, body] of [`<p>Before ${text} after.</p>`, '<p>Other lesson.</p>'].entries())
      await db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3)', [
        uuid(200 + i * 2 + k),
        uuid(100 + i),
        body,
      ]);
  }
}
const snapshot = async () =>
  JSON.stringify((await db.query('SELECT * FROM lms_lessons ORDER BY id')).rows);
const run = (sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

await seed();
const before = await snapshot();
const wanted = JSON.stringify(
  JSON.parse(before).map((l, i) => {
    const r = rows[Math.floor(i / 2)];
    return r ? { ...l, content_body: l.content_body.replace(r.from, () => r.to) } : l;
  })
);
expect('29 runs', await run(go), 'ran');
expect('29 makes the approved changes and nothing else', (await snapshot()) === wanted);
expect(
  '29 again stops, nothing saved',
  [await run(go), (await snapshot()) === wanted],
  ['stopped', true]
);
expect(
  '30 restores everything exactly',
  [await run(undo), (await snapshot()) === before],
  ['ran', true]
);
expect('30 again stops', await run(undo), 'stopped');

for (const r of rows)
  for (const [what, to] of [
    ['was edited', 'edited'],
    ['is there twice', `${r.from} ${r.from}`],
  ]) {
    await seed();
    const { affectedRows } = await db.query(
      `UPDATE lms_lessons SET content_body = replace(content_body, $1, $2)
       WHERE strpos(content_body, $1) > 0 AND module_id = $3`,
      [r.from, to, uuid(100 + rows.indexOf(r))]
    );
    const start = await snapshot();
    expect(
      `29 stops when ${r.ref} ${what}`,
      [affectedRows, await run(go), (await snapshot()) === start],
      [1, 'stopped', true]
    );
  }
await seed();
await db.query('DELETE FROM lms_courses WHERE slug = $1', [rows[0].slug]);
expect('29 stops when a course is missing', await run(go), 'stopped');

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
