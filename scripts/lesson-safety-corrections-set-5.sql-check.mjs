// Proves db/ops/write/23 to 28 (lesson safety corrections, sets 5 and 6) on an embedded Postgres before they
// reach carsi-db. Run: node scripts/lesson-safety-corrections-set-5.sql-check.mjs  (exits 1 on any failure)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

import { lessonPassages, passagesClash } from './lib/lesson-passages.mjs';

const read = (name) => readFileSync(`db/ops/write/${name}.sql`, 'utf8');
const files = {
  23: read('23-lesson-safety-corrections-set-5'),
  24: read('24-revert-lesson-safety-corrections-set-5'),
  25: read('25-structural-drying-short-description'),
  26: read('26-revert-structural-drying-short-description'),
  27: read('27-flooded-subfloor-entry-wording'),
  28: read('28-revert-flooded-subfloor-entry-wording'),
};

// Written out here, not read from the SQL, so a passage aimed at the wrong course cannot pass.
const TARGETS = {
  'introduction-to-drying-industrial-and-manufacturing-sites': [
    'S5-1a',
    'S5-1b',
    'S5-1c',
    'S5-1d',
    'S5-1e',
    'S5-1f',
    'S5-1g',
    'S5-1h',
    'S5-1i',
    'S5-1j',
    'S5-1k',
    'S5-1l',
    'S5-1m',
    'S5-1n',
    'S5-1o',
  ],
  'avian-influenza-awareness-restoration-iaq-facilities': ['S5-2a'],
  'introduction-to-water-damage-litigation-support': [
    'S5-3a',
    'S5-3b',
    'S5-3c',
    'S5-3d',
    'S5-3e',
    'S5-3f',
    'S5-3g',
  ],
  'introduction-to-applied-structural-drying': ['S5-4a', 'S5-4b', 'S5-4i', 'S5-4q'],
  'introduction-to-water-damage-principles': ['S5-4c'],
  'introduction-to-water-extraction-methods': ['S5-4d', 'S5-4o'],
  'introduction-to-advanced-drying-equipment-and-methods': ['S5-4e', 'S5-4m'],
  'introduction-to-infrared-thermography-for-drying': ['S5-4f', 'S5-4j', 'S5-4k', 'S5-4r'],
  'introduction-to-drying-health-care-facilities': ['S5-4g', 'S5-4l'],
  'introduction-to-safety-procedures-for-water-damage-work': ['S5-4h', 'S5-4p'],
  'introduction-to-drying-hospitality-and-lodging-sites': [
    'S5-4n',
    'S5-4s',
    'S5-6a',
    'S5-6b',
    'S5-6c',
    'S5-6d',
    'S5-6e',
    'S5-6f',
    'S5-6g',
    'S5-6h',
  ],
  'introduction-to-restoration-of-antiques-and-fine-furnishings': ['S5-5a'],
  'introduction-to-recovery-of-submerged-items-and-contents': [
    'S5-7a',
    'S5-7b',
    'S5-7c',
    'S5-7d',
    'S5-7e',
    'S5-7g',
    'S5-7h',
    'S5-7i',
    'S5-7j',
    'S5-7k',
  ],
};
const STRUCTURAL = 'introduction-to-applied-structural-drying';
const SAFETY = 'introduction-to-safety-procedures-for-water-damage-work';

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`}`
  );
};

/** Rows of (ref, slug, old, new), or (ref, old, new) in one course. Throws if any row is unread. */
function passages(sql, slug) {
  const end = sql.indexOf(') AS v(ref,');
  const start = sql.lastIndexOf('(VALUES', end);
  if (end < 0 || start < 0) throw new Error('No passage list found.');
  const list = sql.slice(start + '(VALUES'.length, end);
  const row =
    /\(\s*'([A-Z0-9a-z-]+)'\s*,\s*(?:'([a-z0-9-]+)'\s*,\s*)?\$t\$([\s\S]*?)\$t\$\s*,\s*\$t\$([\s\S]*?)\$t\$\s*\)/g;
  if (list.replace(row, '').replace(/[\s,]/g, '')) throw new Error('A passage could not be read.');
  return [...list.matchAll(row)].map(([, ref, course, from, to]) => ({
    ref,
    slug: course ?? slug,
    from,
    to,
  }));
}
const five = passages(files[23]);
const six = passages(files[27], SAFETY);
const flip = (list) => list.map((r) => ({ ...r, from: r.to, to: r.from }));
const sorted = (list) => [...list].sort((a, b) => a.ref.localeCompare(b.ref));

const targets = Object.entries(TARGETS).flatMap(([slug, refs]) =>
  refs.map((ref) => `${ref} ${slug}`)
);
expect(
  '23 names the approved passages and their courses',
  five.map((r) => `${r.ref} ${r.slug}`).sort(),
  targets.sort()
);
expect('24 is the exact inverse of 23', sorted(passages(files[24])), sorted(flip(five)));
expect('28 is the exact inverse of 27', sorted(passages(files[28], SAFETY)), sorted(flip(six)));

// Earlier files run first. A passage they replace would no longer be there, except where 23 changes file 20's wording.
const earlier = [
  '10-lesson-safety-corrections',
  '14-lesson-safety-corrections-set-2',
  '18-lesson-safety-corrections-set-3',
  '20-lesson-safety-corrections-set-4',
].flatMap((name) => lessonPassages(read(name)));
const ours = [...five, ...six];
const course = (r) => ({ ...r, module: r.slug });
expect(
  'no passage was already replaced by files 10, 14, 18 or 20',
  ours.filter((r) => earlier.some((e) => passagesClash(course(e), course(r), 8))).map((r) => r.ref),
  []
);
const added = (r) => earlier.some((e) => e.slug === r.slug && e.to.includes(r.from));
expect(
  'only 7c and 7d change wording that file 20 adds',
  ours
    .filter(added)
    .map((r) => r.ref)
    .sort(),
  ['S5-7c', 'S5-7d']
);
expect(
  'no two passages overlap',
  ours
    .filter((r, i) => ours.some((o, j) => i < j && passagesClash(course(r), course(o), 8)))
    .map((r) => r.ref),
  []
);

// The question before and after, read from the files, so the seed and the live row change together.
const texts = (sql) =>
  [...sql.slice(sql.indexOf('UPDATE lms_quiz_questions')).matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map(
    (m) => m[1]
  );
const [newQ, n0, n1, n2, n3, newWhy, oldQ, oldWhy, o0, o1, o2, o3] = texts(files[27]);
const question = {
  from: { text: oldQ, options: [o0, o1, o2, o3], why: oldWhy },
  to: { text: newQ, options: [n0, n1, n2, n3], why: newWhy },
};
const quiz = JSON.parse(readFileSync(`data/seed/${SAFETY}-quiz.json`, 'utf8')).quizzes[0];
const seeded = quiz.questions.find((q) => q.questionText === newQ);
expect(
  'the seed quiz holds the new question',
  [seeded?.options, seeded?.explanation, seeded?.correctIndex],
  [question.to.options, newWhy, 1]
);
const passage = six.find((r) => r.ref === 'W1').to;
expect('the question quotes the corrected lesson', passage, seeded?.sourceQuote);
expect(
  'no later file changes the passage the question quotes',
  ['31-lesson-corrections-set-7a', '33-lesson-corrections-set-7b'].filter((name) =>
    [...read(name).matchAll(/\('S\d-\d+', '[a-z0-9-]+',\s*\$t\$([\s\S]*?)\$t\$,/g)].some(
      ([, from]) => passage.includes(from) || from.includes(passage)
    )
  ),
  []
);

// The wording was approved as it stands. A later edit to both a file and its undo would pass every check above.
const approved = (sql) =>
  createHash('sha256')
    .update(sql.slice(sql.indexOf('DO $do$')))
    .digest('hex')
    .slice(0, 16);
expect(
  'the approved wording is unchanged',
  [23, 25, 27].map((n) => approved(files[n])),
  ['3b2711a1b6cfa7dc', '64d3d4b8876e3a15', '311e79de73d0ce36']
);

const slugs = [...new Set([...Object.keys(TARGETS), SAFETY])];
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Written out here, not read from the file, so file 25 cannot set its own expected answer.
const SHORT_NEW = 'produce clear monitoring and documentation records for insurers and clients.';
const SHORT = files[25].match(/\$t\$([\s\S]*?)\$t\$/)[1];

/** Each course gets two lessons, so a passage has to be found, not assumed. */
async function seed(db, side = 'from') {
  await db.exec(`
    DROP TABLE IF EXISTS lms_quiz_questions, lms_quizzes, lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique, short_description text);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid, content_body text);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid, question_text text, options jsonb, correct_index int, explanation text);`);
  const add = (table, v) =>
    db.query(`INSERT INTO ${table} VALUES (${v.map((_, i) => `$${i + 1}`).join(',')})`, v);
  for (const [i, slug] of [...slugs, 'another-course'].entries()) {
    await add('lms_courses', [
      uuid(i),
      slug,
      slug === STRUCTURAL ? `You will ${side === 'to' ? SHORT_NEW : SHORT} More.` : 'x',
    ]);
    // The same old words in another course must be left alone.
    const mine = ours.filter((r) => r.slug === slug || slug === 'another-course');
    for (const half of [0, 1]) {
      const id = 100 + i * 2 + half;
      await add('lms_modules', [uuid(id), uuid(i)]);
      const at = slug === 'another-course' ? 'from' : side;
      const text = mine
        .filter((_, k) => k % 2 === half)
        .map((r) => `<p>Before ${r[at]} after.</p>`);
      await add('lms_lessons', [uuid(id + 400), uuid(id), text.join('')]);
    }
  }
  await add('lms_quizzes', [quiz.quizId, uuid(slugs.indexOf(SAFETY))]);
  const q = question[side];
  const options = JSON.stringify(q.options.map((text) => ({ text })));
  await add('lms_quiz_questions', [uuid(900), quiz.quizId, q.text, options, 1, q.why]);
  await add('lms_quiz_questions', [uuid(901), quiz.quizId, 'Another?', '["a","b"]', 0, 'y']);
}
const snapshot = async (db) => {
  const out = [];
  for (const t of [
    'lms_courses',
    'lms_modules',
    'lms_lessons',
    'lms_quizzes',
    'lms_quiz_questions',
  ])
    out.push((await db.query(`SELECT * FROM ${t} ORDER BY id`)).rows);
  return JSON.stringify(out);
};
const run = (db, sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

const db = new PGlite();
await seed(db, 'to');
const finished = await snapshot(db);
await seed(db);
const before = await snapshot(db);
for (const [go, undo] of [
  [23, 24],
  [25, 26],
  [27, 28],
]) {
  const start = await snapshot(db);
  expect(`${go} runs`, await run(db, files[go]), 'ran');
  const done = await snapshot(db);
  expect(
    `${go} a second time stops and saves nothing`,
    [await run(db, files[go]), (await snapshot(db)) === done],
    ['stopped', true]
  );
  expect(
    `${undo} restores everything exactly`,
    [await run(db, files[undo]), (await snapshot(db)) === start],
    ['ran', true]
  );
  expect(`${undo} a second time stops`, await run(db, files[undo]), 'stopped');
  await run(db, files[go]);
}
expect(
  '23, 25 and 27 make the approved changes and nothing else',
  (await snapshot(db)) === finished
);
for (const undo of [28, 26, 24]) await run(db, files[undo]);
expect('all three undone restores everything exactly', (await snapshot(db)) === before);

/** Refills the database, breaks one thing, and expects a stop that saves nothing. */
const refuses = async (label, sql, change, params) => {
  await seed(db);
  const { affectedRows } = await db.query(change, params);
  const start = await snapshot(db);
  expect(
    label,
    [affectedRows > 0, await run(db, sql), (await snapshot(db)) === start],
    [true, 'stopped', true]
  );
};
const swap = `UPDATE lms_lessons SET content_body = replace(content_body, $1, $2) WHERE strpos(content_body, $1) > 0
  AND module_id IN (SELECT m.id FROM lms_modules m JOIN lms_courses c ON c.id = m.course_id WHERE c.slug = $3)`;
for (const [name, list] of [
  [23, five],
  [27, six],
])
  for (const r of list) {
    await refuses(`${name} stops when ${r.ref} was edited`, files[name], swap, [
      r.from,
      'edited',
      r.slug,
    ]);
    await refuses(`${name} stops when ${r.ref} is there twice`, files[name], swap, [
      r.from,
      `${r.from} ${r.from}`,
      r.slug,
    ]);
  }
for (const [go, undo, list] of [
  [23, 24, five],
  [27, 28, six],
])
  for (const r of list) {
    await seed(db);
    await run(db, files[go]);
    const { affectedRows } = await db.query(swap, [r.to, `${r.to} ${r.to}`, r.slug]);
    const start = await snapshot(db);
    expect(
      `${undo} stops when the corrected ${r.ref} is there twice`,
      [affectedRows > 0, await run(db, files[undo]), (await snapshot(db)) === start],
      [true, 'stopped', true]
    );
  }
for (const mixed of [false, true]) {
  await seed(db);
  const stored = question.from.options.map((text, i) => (mixed && i % 2 ? { text, id: i } : text));
  await db.query('UPDATE lms_quiz_questions SET options = $1 WHERE question_text = $2', [
    JSON.stringify(stored),
    oldQ,
  ]);
  const start = await snapshot(db);
  const ran = await run(db, files[27]);
  const { rows: held } = await db.query(
    'SELECT options FROM lms_quiz_questions WHERE question_text = $1',
    [newQ]
  );
  expect(
    `27 and 28 keep ${mixed ? 'mixed' : 'plain'} options in their own shape`,
    [
      ran,
      held[0]?.options.map((o) => typeof o),
      await run(db, files[28]),
      (await snapshot(db)) === start,
    ],
    ['ran', stored.map((o) => typeof o), 'ran', true]
  );
}
for (const set of [
  "explanation = 'edited'",
  'correct_index = 2',
  "options = '[]'",
  "options = '{}'",
  "options = 'null'",
  'options = NULL',
])
  await refuses(
    `27 stops when the question has ${set}`,
    files[27],
    `UPDATE lms_quiz_questions SET ${set} WHERE question_text = $1`,
    [oldQ]
  );
// An old and a corrected copy side by side would leave the undo stuck, so neither file may start.
for (const [n, first, side] of [
  [27, null, 'to'],
  [28, 27, 'from'],
]) {
  await seed(db);
  if (first) await run(db, files[first]);
  const q = question[side];
  await db.query('INSERT INTO lms_quiz_questions VALUES ($1, $2, $3, $4, 1, $5)', [
    uuid(990),
    quiz.quizId,
    q.text,
    JSON.stringify(q.options),
    q.why,
  ]);
  const start = await snapshot(db);
  expect(
    `${n} stops when an old and a corrected copy of the question both exist`,
    [await run(db, files[n]), (await snapshot(db)) === start],
    ['stopped', true]
  );
}
await refuses(
  '23 stops when a course is missing',
  files[23],
  'DELETE FROM lms_courses WHERE slug = $1',
  [STRUCTURAL]
);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
