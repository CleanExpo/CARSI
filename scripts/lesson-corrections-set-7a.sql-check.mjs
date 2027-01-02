// Proves db/ops/write/31 and 32 (lesson corrections, set 7a) on an embedded Postgres before they reach carsi-db.
// Run: node scripts/lesson-corrections-set-7a.sql-check.mjs  (exits 1 on any failure)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

import { lessonPassages, passagesClash } from './lib/lesson-passages.mjs';

const read = (name) => readFileSync(`db/ops/write/${name}.sql`, 'utf8');
const go = read('31-lesson-corrections-set-7a');
const undo = read('32-revert-lesson-corrections-set-7a');

// Written out here, not read from the SQL, so a passage aimed at the wrong course cannot pass.
const TARGETS = {
  'introduction-to-safety-procedures-for-water-damage-work': [1, 2],
  'introduction-to-applied-structural-drying': [3, 4],
  'introduction-to-advanced-drying-equipment-and-methods': [6, 7, 8, 9, 10, 11, 12, 13],
  'introduction-to-water-damage-principles': [15, 16, 17, 18],
  'introduction-to-water-damage-in-commercial-buildings': [20, 21],
  'introduction-to-water-extraction-methods': [22, 23],
  'introduction-to-using-personal-protective-equipment': [24],
  'introduction-to-odour-control-and-removal-techniques': [26, 27, 28],
  'introduction-to-structural-drying-concepts': [29],
  'introduction-to-water-damage-restoration': [30],
};

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)}`}`);
};

const T = String.raw`\$t\$([\s\S]*?)\$t\$`;
const passages = (sql) =>
  [
    ...sql.matchAll(new RegExp(String.raw`\('(S7-\d+)', '([a-z0-9-]+)',\s*${T},\s*${T}\)`, 'g')),
  ].map(([, ref, slug, from, to]) => ({ ref, slug, from, to }));
const list = (s) => [...s.matchAll(new RegExp(T, 'g'))].map((m) => m[1]);
const questions = (sql) =>
  [
    ...sql.matchAll(
      new RegExp(
        String.raw`\('(S7-Q\d+)', '([a-z0-9-]+)', '([0-9a-f-]{36})'::uuid, ${T}, (\d),\s*ARRAY\[([\s\S]*?)\], ${T},\s*ARRAY\[([\s\S]*?)\], ${T}\)`,
        'g'
      )
    ),
  ].map(([, ref, slug, quiz, text, correct, o1, w1, o2, w2]) => ({
    ref,
    slug,
    quiz,
    text,
    correct: Number(correct),
    from: { options: list(o1), why: w1 },
    to: { options: list(o2), why: w2 },
  }));
const flip = (rows) => rows.map((r) => ({ ...r, from: r.to, to: r.from }));

const rows = passages(go);
const asked = questions(go);
expect(
  '31 names the approved passages and their courses',
  rows.map((r) => `${r.ref} ${r.slug}`).sort(),
  Object.entries(TARGETS)
    .flatMap(([slug, refs]) => refs.map((n) => `S7-${n} ${slug}`))
    .sort()
);
expect(
  '31 names the three quiz questions',
  asked.map((q) => q.ref),
  ['S7-Q5', 'S7-Q14', 'S7-Q19']
);
expect(
  '32 is the exact inverse of 31',
  [passages(undo), questions(undo)],
  [flip(rows), flip(asked)]
);

const bank = (slug) =>
  JSON.parse(readFileSync(`data/seed/${slug}-quiz.json`, 'utf8')).quizzes.flatMap((z) =>
    z.questions.map((q) => ({ ...q, quiz: z.quizId }))
  );
for (const q of asked) {
  const seeded = bank(q.slug).find((x) => x.quiz === q.quiz && x.questionText === q.text);
  expect(
    `${q.ref} matches the seed quiz`,
    [seeded?.options, seeded?.explanation, seeded?.correctIndex],
    [q.to.options, q.to.why, q.correct]
  );
}

const course = (r) => ({ ...r, module: r.slug });
const earlier = [
  '10-lesson-safety-corrections',
  '14-lesson-safety-corrections-set-2',
  '18-lesson-safety-corrections-set-3',
  '20-lesson-safety-corrections-set-4',
].flatMap((name) => lessonPassages(read(name)));
const others = ['23-lesson-safety-corrections-set-5', '29-switchboard-front-use'].flatMap((name) =>
  [
    ...read(name).matchAll(
      new RegExp(String.raw`\('([A-Z0-9a-z-]+)', '([a-z0-9-]+)',\s*${T},\s*${T}\)`, 'g')
    ),
  ].map(([, ref, slug, from, to]) => ({ ref, slug, from, to }))
);
expect('the other files were read', [others.length], [66]);
expect(
  'no passage was already replaced by an earlier file',
  rows
    .filter((r) => [...earlier, ...others].some((e) => passagesClash(course(e), course(r), 8)))
    .map((r) => r.ref),
  []
);
expect(
  'no two passages overlap',
  rows
    .filter((r, i) => rows.some((o, j) => i < j && passagesClash(course(r), course(o), 8)))
    .map((r) => r.ref),
  []
);
expect(
  'the approved wording is unchanged',
  createHash('sha256')
    .update(JSON.stringify([rows, asked]))
    .digest('hex')
    .slice(0, 16),
  '742012b76acdb212'
);

const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const db = new PGlite();
const slugs = Object.keys(TARGETS);
async function seed(side = 'from') {
  await db.exec(`
    DROP TABLE IF EXISTS lms_quiz_questions, lms_quizzes, lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid, content_body text);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid, question_text text, options jsonb, correct_index int, explanation text);`);
  const add = (table, v) =>
    db.query(`INSERT INTO ${table} VALUES (${v.map((_, i) => `$${i + 1}`).join(',')})`, v);
  for (const [i, slug] of [...slugs, 'another-course'].entries()) {
    const other = slug === 'another-course';
    await add('lms_courses', [uuid(i), slug]);
    await add('lms_modules', [uuid(100 + i), uuid(i)]);
    // Two lessons a course, so a passage has to be found. The same words in another course must be left alone.
    for (const half of [0, 1]) {
      const text = rows
        .filter((r) => other || r.slug === slug)
        .filter((_, k) => k % 2 === half)
        .map((r) => `<p>Before ${r[other ? 'from' : side]} after.</p>`);
      await add('lms_lessons', [uuid(200 + i * 2 + half), uuid(100 + i), text.join('')]);
    }
  }
  for (const [i, q] of asked.entries()) {
    await add('lms_quizzes', [q.quiz, uuid(slugs.indexOf(q.slug))]);
    const options = JSON.stringify(q[side].options.map((text) => ({ text })));
    await add('lms_quiz_questions', [
      uuid(900 + i),
      q.quiz,
      q.text,
      options,
      q.correct,
      q[side].why,
    ]);
    await add('lms_quiz_questions', [uuid(950 + i), q.quiz, 'Another?', '["a","b"]', 0, 'y']);
  }
}
const snapshot = async () => {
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
const run = (sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

await seed('to');
const wanted = await snapshot();
await seed();
const before = await snapshot();
expect('31 runs', await run(go), 'ran');
expect('31 makes the approved changes and nothing else', (await snapshot()) === wanted);
expect(
  '31 again stops, nothing saved',
  [await run(go), (await snapshot()) === wanted],
  ['stopped', true]
);
expect(
  '32 restores everything exactly',
  [await run(undo), (await snapshot()) === before],
  ['ran', true]
);
expect('32 again stops', await run(undo), 'stopped');

const refuses = async (label, change, params) => {
  await seed();
  const { affectedRows } = await db.query(change, params);
  const start = await snapshot();
  expect(label, [affectedRows, await run(go), (await snapshot()) === start], [1, 'stopped', true]);
};
for (const r of rows)
  for (const [what, to] of [
    ['was edited', 'edited'],
    ['is there twice', `${r.from} ${r.from}`],
  ])
    await refuses(
      `31 stops when ${r.ref} ${what}`,
      `UPDATE lms_lessons SET content_body = replace(content_body, $1, $2)
       WHERE strpos(content_body, $1) > 0 AND module_id = $3`,
      [r.from, to, uuid(100 + slugs.indexOf(r.slug))]
    );
for (const r of rows) {
  await seed();
  await run(go);
  const { affectedRows } = await db.query(
    `UPDATE lms_lessons SET content_body = replace(content_body, $1, $2)
     WHERE strpos(content_body, $1) > 0 AND module_id = $3`,
    [r.to, `${r.to} ${r.to}`, uuid(100 + slugs.indexOf(r.slug))]
  );
  const start = await snapshot();
  expect(
    `32 stops when the corrected ${r.ref} is there twice`,
    [affectedRows, await run(undo), (await snapshot()) === start],
    [1, 'stopped', true]
  );
}
for (const mixed of [false, true]) {
  await seed();
  for (const [i, q] of asked.entries())
    await db.query('UPDATE lms_quiz_questions SET options = $1 WHERE id = $2', [
      JSON.stringify(q.from.options.map((text, k) => (mixed && k % 2 ? { text, id: k } : text))),
      uuid(900 + i),
    ]);
  const start = await snapshot();
  const shapes = async () =>
    (await db.query('SELECT options FROM lms_quiz_questions ORDER BY id')).rows.map((q) =>
      q.options.map((o) => typeof o)
    );
  const held = await shapes();
  expect(
    `31 and 32 keep ${mixed ? 'mixed' : 'plain'} options in their own shape`,
    [await run(go), await shapes(), await run(undo), (await snapshot()) === start],
    ['ran', held, 'ran', true]
  );
}
for (const q of asked)
  for (const set of [
    "explanation = 'edited'",
    'correct_index = 3',
    "options = '[]'",
    "options = '{}'",
    "options = 'null'",
    'options = NULL',
    // One answer reworded, and the same answers in another order.
    `options = jsonb_set(options, '{1}', '"edited"')`,
    "options = jsonb_set(options, '{1,text}', '\"edited\"')",
    'options = (SELECT jsonb_agg(v ORDER BY n DESC) FROM jsonb_array_elements(options) WITH ORDINALITY AS e(v, n))',
  ])
    await refuses(
      `31 stops when ${q.ref} has ${set}`,
      `UPDATE lms_quiz_questions SET ${set} WHERE question_text = $1`,
      [q.text]
    );
// An old and a corrected copy side by side would leave the undo stuck, so 31 must not start, and nor must 32.
for (const q of asked) {
  const copy = (side) => [
    uuid(990),
    q.quiz,
    q.text,
    JSON.stringify(q[side].options.map((text) => ({ text }))),
    q.correct,
    q[side].why,
  ];
  const add = 'INSERT INTO lms_quiz_questions VALUES ($1, $2, $3, $4, $5, $6)';
  await refuses(`31 stops when ${q.ref} already has a corrected copy`, add, copy('to'));
  await seed('to');
  await db.query(add, copy('from'));
  const start = await snapshot();
  expect(
    `32 stops when ${q.ref} also has an old copy`,
    [await run(undo), (await snapshot()) === start],
    ['stopped', true]
  );
}
await refuses('31 stops when a course is missing', 'DELETE FROM lms_courses WHERE slug = $1', [
  slugs[0],
]);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
