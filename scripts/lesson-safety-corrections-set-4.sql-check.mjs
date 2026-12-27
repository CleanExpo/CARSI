// Proves db/ops/write/20 and 21 (lesson safety corrections, set 4) on an embedded Postgres before they
// reach carsi-db. Run: node scripts/lesson-safety-corrections-set-4.sql-check.mjs  (exits 1 on any failure)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

import { lessonPassages as passages, passagesClash } from './lib/lesson-passages.mjs';

// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const TARGETS = [
  [
    'U1',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '134d67f1-a368-4fcb-b4d8-a0db08beb8d4',
  ],
  [
    'U2',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '134d67f1-a368-4fcb-b4d8-a0db08beb8d4',
  ],
  [
    'U3',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'f815c702-1e7d-4cc6-85a5-427ce419e958',
  ],
  [
    'U4',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'e923a0b8-25dc-4326-844b-5dae06dbdb48',
  ],
  [
    'U5',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'e923a0b8-25dc-4326-844b-5dae06dbdb48',
  ],
  [
    'U6',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'e923a0b8-25dc-4326-844b-5dae06dbdb48',
  ],
  [
    'U7',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'U8',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'U9',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'U10',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'W1',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'bc8e75d0-4bc9-4940-b58a-ba4937151263',
  ],
  [
    'W2',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'bc8e75d0-4bc9-4940-b58a-ba4937151263',
  ],
  [
    'W3',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'bc8e75d0-4bc9-4940-b58a-ba4937151263',
  ],
  [
    'W4',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'bc8e75d0-4bc9-4940-b58a-ba4937151263',
  ],
  [
    'W5',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '7a9e3786-f111-4db8-b698-1d5a2c3a6970',
  ],
  [
    'W6',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '7a9e3786-f111-4db8-b698-1d5a2c3a6970',
  ],
  [
    'W7',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'fba21062-3947-4b21-bcc3-925b26211fe7',
  ],
  [
    'W8',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'fba21062-3947-4b21-bcc3-925b26211fe7',
  ],
  [
    'W9',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'fba21062-3947-4b21-bcc3-925b26211fe7',
  ],
  [
    'W10',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'W11',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '134d67f1-a368-4fcb-b4d8-a0db08beb8d4',
  ],
  [
    'U11',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '134d67f1-a368-4fcb-b4d8-a0db08beb8d4',
  ],
  [
    'U12',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'f815c702-1e7d-4cc6-85a5-427ce419e958',
  ],
  [
    'W12',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'f815c702-1e7d-4cc6-85a5-427ce419e958',
  ],
  [
    'W13',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'f815c702-1e7d-4cc6-85a5-427ce419e958',
  ],
  [
    'W14',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'f815c702-1e7d-4cc6-85a5-427ce419e958',
  ],
  [
    'W15',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '7a9e3786-f111-4db8-b698-1d5a2c3a6970',
  ],
  [
    'W16',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'fba21062-3947-4b21-bcc3-925b26211fe7',
  ],
  [
    'W17',
    'introduction-to-ultraviolet-light-and-fluorescence',
    'fba21062-3947-4b21-bcc3-925b26211fe7',
  ],
  [
    'S1',
    'introduction-to-recovery-of-submerged-items-and-contents',
    'a276b120-de74-4d00-93ec-612fd1085826',
  ],
  [
    'E1',
    'introduction-to-drying-educational-and-institutional-sites',
    '62bfeef3-29fa-49c8-bd1c-21f3afe2783e',
  ],
  [
    'E2',
    'introduction-to-drying-educational-and-institutional-sites',
    '62bfeef3-29fa-49c8-bd1c-21f3afe2783e',
  ],
  ['L1', 'introduction-to-water-damage-litigation-support', '34c28c68-77fe-481b-94f5-b6a7eed2868f'],
  [
    'A1',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '506695ad-4166-4ae4-8fff-163906271fb4',
  ],
  [
    'A2',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '506695ad-4166-4ae4-8fff-163906271fb4',
  ],
  [
    'A3',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '8c109b5f-fc10-4efa-91ad-4ada7f617e25',
  ],
  [
    'A4',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '6a536b25-3f0d-413e-87a5-1f1ee8c54669',
  ],
  [
    'A5',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '75d86350-4ecd-4057-b2c4-fee432a104b2',
  ],
  [
    'A6',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '75d86350-4ecd-4057-b2c4-fee432a104b2',
  ],
  [
    'A7',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '75d86350-4ecd-4057-b2c4-fee432a104b2',
  ],
  [
    'I1',
    'introduction-to-drying-industrial-and-manufacturing-sites',
    'c07b0790-25b9-41ac-a928-177087e97fd9',
  ],
  [
    'I2',
    'introduction-to-drying-industrial-and-manufacturing-sites',
    'dd953b32-38d8-4c34-a88f-fe76abc9eea9',
  ],
  [
    'I3',
    'introduction-to-drying-industrial-and-manufacturing-sites',
    'dd953b32-38d8-4c34-a88f-fe76abc9eea9',
  ],
  ['L2', 'introduction-to-water-damage-litigation-support', 'e7ad9116-c042-4752-9e12-97a63986ed1c'],
  [
    'A8',
    'introduction-to-restoration-of-antiques-and-fine-furnishings',
    '6a536b25-3f0d-413e-87a5-1f1ee8c54669',
  ],
  [
    'H2',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    'd9d1e11d-4c3c-4d36-9f08-46e190b65395',
  ],
  [
    'H3',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    '5d5d9853-f8b4-4058-b6fa-882d8c91b400',
  ],
  [
    'H1',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    'b86be1d8-2196-4b09-b019-376a8c6c19c3',
  ],
  [
    'W18',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '72de9665-4b79-4fcd-ad27-0ffeac0d125b',
  ],
  [
    'W19',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '7a9e3786-f111-4db8-b698-1d5a2c3a6970',
  ],
  [
    'W20',
    'introduction-to-ultraviolet-light-and-fluorescence',
    '073f508a-dabd-4006-b2cb-e5fbc3b5367e',
  ],
  [
    'T1',
    'introduction-to-infrared-thermography-for-drying',
    'e71b54b4-7da5-4843-8dc6-fb57348b94ee',
  ],
  [
    'T2',
    'introduction-to-infrared-thermography-for-drying',
    'e71b54b4-7da5-4843-8dc6-fb57348b94ee',
  ],
  [
    'T3',
    'introduction-to-infrared-thermography-for-drying',
    'e71b54b4-7da5-4843-8dc6-fb57348b94ee',
  ],
  [
    'T4',
    'introduction-to-infrared-thermography-for-drying',
    '1972da32-1e1c-4550-a455-8184aa02b427',
  ],
  [
    'T5',
    'introduction-to-infrared-thermography-for-drying',
    'f1166aa4-6022-4184-8f35-b534227b4bd5',
  ],
  ['T6', 'introduction-to-iaq-and-mould', 'cad21ec0-5fcb-45d6-ace8-da5756d19bff'],
  ['T7', 'level-1-mould-remediation-2cc96b85', 'a4d959f6-6d9b-467b-b442-a56c3726cfff'],
  [
    'E3',
    'introduction-to-drying-educational-and-institutional-sites',
    '62bfeef3-29fa-49c8-bd1c-21f3afe2783e',
  ],
  [
    'E4',
    'introduction-to-drying-educational-and-institutional-sites',
    '62bfeef3-29fa-49c8-bd1c-21f3afe2783e',
  ],
  [
    'E5',
    'introduction-to-drying-educational-and-institutional-sites',
    '62bfeef3-29fa-49c8-bd1c-21f3afe2783e',
  ],
  [
    'I4',
    'introduction-to-drying-industrial-and-manufacturing-sites',
    'c07b0790-25b9-41ac-a928-177087e97fd9',
  ],
];

const fwd = readFileSync('db/ops/write/20-lesson-safety-corrections-set-4.sql', 'utf8');
const back = readFileSync('db/ops/write/21-revert-lesson-safety-corrections-set-4.sql', 'utf8');
const rows = passages(fwd);

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`}`
  );
};

const slugs = [...new Set(TARGETS.map((t) => t[1]))];
const modules = [...new Set(TARGETS.map((t) => t[2]))];
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lessonOf = (module) => uuid(500 + modules.indexOf(module));
const body = (module, side) =>
  `<p>Start.</p>${rows
    .filter((r) => r.module === module)
    .map((r) => `<p>Before ${r[side]} after.</p>`)
    .join('')}<p>End.</p>`;

/** A fresh database holding the courses, plus an unrelated course. */
async function seed(side = 'from', db = new PGlite()) {
  await db.exec(`
    DROP TABLE IF EXISTS lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid references lms_modules, title text, content_body text);`);
  const insert = (table, values) =>
    db.query(
      `INSERT INTO ${table} VALUES (${values.map((_, i) => `$${i + 1}`).join(',')})`,
      values
    );
  for (const [i, slug] of [...slugs, 'another-course'].entries())
    await insert('lms_courses', [uuid(i), slug]);
  for (const moduleId of modules) {
    const slug = TARGETS.find((t) => t[2] === moduleId)[1];
    await insert('lms_modules', [moduleId, uuid(slugs.indexOf(slug))]);
    await insert('lms_lessons', [lessonOf(moduleId), moduleId, 'Lesson', body(moduleId, side)]);
  }
  // The same old words in another course must be left alone.
  const other = uuid(slugs.length);
  await insert('lms_modules', [uuid(900), other]);
  await insert('lms_lessons', [uuid(901), uuid(900), 'Unrelated', rows[0].from]);
  return db;
}
/** Every row of every table, so a change anywhere shows. */
const snapshot = async (db) => {
  const out = [];
  for (const t of ['lms_courses', 'lms_modules', 'lms_lessons'])
    out.push((await db.query(`SELECT * FROM ${t} ORDER BY id`)).rows);
  return JSON.stringify(out);
};
const run = (db, sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

expect(
  '20 names the reviewed passages and their modules',
  rows.map((r) => [r.ref, r.slug, r.module]),
  TARGETS
);
expect(
  '21 is the exact inverse of 20',
  passages(back).reverse(),
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);
// Files 10, 14 and 18 run first. (Files 12 and 16 change two courses that 20 does not touch.) A passage they already replace would no longer be there for 20 to find.
const EARLIER = [
  ['db/ops/write/10-lesson-safety-corrections.sql', 20],
  ['db/ops/write/14-lesson-safety-corrections-set-2.sql', 23],
  ['db/ops/write/18-lesson-safety-corrections-set-3.sql', 16],
];
const earlier = EARLIER.map(([file]) => passages(readFileSync(file, 'utf8')));
expect(
  'every passage in the earlier files was read',
  earlier.map((list) => list.length),
  EARLIER.map(([, count]) => count)
);
const clashes = (list) =>
  rows.filter((r) => list.some((e) => passagesClash(e, r))).map((r) => `${r.ref} ${r.from}`);
expect(
  '20 leaves alone every passage an earlier file has already corrected',
  clashes(earlier.flat()),
  []
);
// The guard itself: each way two files can touch the same words must be caught.
const [first] = rows;
const words = first.from.split(' ');
for (const [label, from] of [
  ['the same passage', first.from],
  ['a longer passage around it', `Before ${first.from} after`],
  ['a shorter passage inside it', words.slice(1, -1).join(' ')],
  ['a passage that runs into its start', `Before ${words.slice(0, -2).join(' ')}`],
  ['a passage that runs out of its end', `${words.slice(2).join(' ')} after`],
])
  expect(`the overlap check catches ${label}`, clashes([{ ...first, from }]).length, 1);
expect(
  'the overlap check ignores the same words in another lesson',
  clashes([{ ...first, module: uuid(999) }]),
  []
);
const spaced = fwd.replace("'::uuid,", "' :: uuid ,");
expect(
  'other spacing in the SQL hides no passage',
  [spaced !== fwd, passages(spaced).length],
  [true, rows.length]
);
let refusedToRead = false;
try {
  passages(fwd.replace(/'([0-9a-f-]{36})'::uuid/, "CAST('$1' AS uuid)"));
} catch {
  refusedToRead = true;
}
expect('a passage written another way stops the check', refusedToRead);
for (const [name, sql] of [
  ['20', fwd],
  ['21', back],
]) {
  const lock = sql.search(/PERFORM 1 FROM lms_courses[^;]*FOR UPDATE;/);
  expect(
    `${name} locks the courses before any lesson`,
    lock > 0 && lock < sql.indexOf('FROM lms_lessons')
  );
  expect(
    `${name} locks every course`,
    slugs.every((s) => sql.slice(lock, sql.indexOf('FOR UPDATE;', lock)).includes(`'${s}'`))
  );
}

const before = await snapshot(await seed('from'));
const after = await snapshot(await seed('to'));
const db = await seed();
expect('20 runs', await run(db, fwd), 'ran');
expect('20 changes its passages and nothing else', (await snapshot(db)) === after);
expect('20 a second time stops', await run(db, fwd), 'stopped');
expect('the second run saved nothing', (await snapshot(db)) === after);
expect('21 runs', await run(db, back), 'ran');
expect('21 restores everything exactly', (await snapshot(db)) === before);
expect('21 a second time stops', await run(db, back), 'stopped');
expect('the second undo saved nothing', (await snapshot(db)) === before);
// Each state below must stop the run and leave every row as it was.
// One database is refilled for each state, because starting a new one each time is slow.
const shared = new PGlite();
const refuses = async (label, sql, side, change, params) => {
  const target = await seed(side, shared);
  const { affectedRows } = await target.query(change, params);
  const start = await snapshot(target);
  expect(
    label,
    [affectedRows, await run(target, sql), (await snapshot(target)) === start],
    [1, 'stopped', true]
  );
};
const setBody = 'UPDATE lms_lessons SET content_body = $2 WHERE id = $1';
for (const [name, sql, side, to] of [
  ['20', fwd, 'from', 'to'],
  ['21', back, 'to', 'from'],
]) {
  // Every passage on its own, so one left out of the checks cannot hide.
  for (const [i, r] of rows.entries()) {
    const text = body(r.module, side);
    const id = lessonOf(r.module);
    const tag = `${name} row ${i + 1} (${r.ref})`;
    await refuses(`${tag} stops when the passage was edited`, sql, side, setBody, [
      id,
      text.replace(r[side], 'edited'),
    ]);
    await refuses(`${tag} stops when the passage is there twice`, sql, side, setBody, [
      id,
      `${text}<p>${r[side]}</p>`,
    ]);
    await refuses(`${tag} stops when the replacement is there too`, sql, side, setBody, [
      id,
      `${text}<p>${r[to]}</p>`,
    ]);
  }
  const last = modules.at(-1);
  await refuses(
    `${name} stops when a module is in another course`,
    sql,
    side,
    'UPDATE lms_modules SET course_id = $2 WHERE id = $1',
    [last, uuid(slugs.length)]
  );
  await refuses(
    `${name} stops when a lesson is missing`,
    sql,
    side,
    'DELETE FROM lms_lessons WHERE id = $1',
    [lessonOf(last)]
  );
  await refuses(
    `${name} stops when a module holds two lessons`,
    sql,
    side,
    'INSERT INTO lms_lessons VALUES ($1, $2, $3, $4)',
    [uuid(903), last, 'Second', 'x']
  );
  await refuses(
    `${name} stops when a lesson is empty`,
    sql,
    side,
    'UPDATE lms_lessons SET content_body = NULL WHERE id = $1',
    [lessonOf(last)]
  );
}

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
