// Proves db/ops/write/18 and 19 (lesson safety corrections, set 3) on an embedded Postgres before they
// reach carsi-db. Run: node scripts/lesson-safety-corrections-set-3.sql-check.mjs  (exits 1 on any failure)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

import { lessonPassages as passages, passagesClash } from './lib/lesson-passages.mjs';

const QUIZ_COURSE = 'introduction-to-water-extraction-methods';
const QUIZ = '8298b386-793a-44ea-b490-92f09392d353';
// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const TARGETS = [
  [
    'E1',
    'air-movers-for-professional-restoration-specs-selection-on-site-assessment',
    'dc374667-ad8c-4201-b4b6-6dbcf86865a0',
  ],
  ['E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'],
  ['E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'],
  ['E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'],
  ['E3', 'introduction-to-water-extraction-methods', '382b71ad-e8c2-4865-9be0-f1da07049c28'],
  ['E3', 'introduction-to-water-extraction-methods', '382b71ad-e8c2-4865-9be0-f1da07049c28'],
  ['E3', 'introduction-to-water-extraction-methods', '3b33b665-9f55-4e9a-ae27-87a7e20e0514'],
  ['E3', 'introduction-to-water-extraction-methods', '1535fb55-9a85-414c-ad09-ec195ea628b2'],
  ['E4', 'risk-assessment-course', '35aa5bbf-b3d8-4b76-b792-02c41dc7aca3'],
  ['E4', 'risk-assessment-course', '367b6563-ae1e-47d9-964a-b8dbad6cfa59'],
  [
    'E5',
    'job-safety-and-environmental-analysis-jsea-course',
    '44017552-5dcc-4769-80d8-6a6d1bea8c66',
  ],
  [
    'E6',
    'introduction-to-water-damage-in-commercial-buildings',
    '1a5b1f1d-5a2b-45d6-a6b9-84c1ef15b510',
  ],
  ['M3', 'level-1-mould-remediation-2cc96b85', '94c2dca9-6ad4-4139-88c3-1fd74d5b772f'],
  ['M3', 'level-2-mould-remediation-30ee3492', 'f8cf073e-2a54-45d5-ab70-c2d5dcc52534'],
  ['M3', 'level-2-mould-remediation-30ee3492', 'f8cf073e-2a54-45d5-ab70-c2d5dcc52534'],
  ['M4', 'introduction-to-iaq-and-mould', '51646657-0c00-47f7-bf17-3b9a8cb9c71e'],
];

const fwd = readFileSync('db/ops/write/18-lesson-safety-corrections-set-3.sql', 'utf8');
const back = readFileSync('db/ops/write/19-revert-lesson-safety-corrections-set-3.sql', 'utf8');
const seedFile = JSON.parse(readFileSync(`data/seed/${QUIZ_COURSE}-quiz.json`, 'utf8'));

const questionPairs = (sql) =>
  [
    ...sql.matchAll(
      /\('(E\d)',\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$,\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$\)/g
    ),
  ].map((m) => {
    const side = (text, options, correct, why) => ({
      text,
      options: [...options.matchAll(/\$t\$([^$]*)\$t\$/g)].map((o) => o[1]),
      correct: Number(correct),
      why,
    });
    return { ref: m[1], from: side(m[2], m[3], m[4], m[5]), to: side(m[6], m[7], m[8], m[9]) };
  });
const rows = passages(fwd);
const quiz = questionPairs(fwd);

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

/** A fresh database holding the courses, the quiz, and an unrelated course and question. */
async function seed(side = 'from', plainOptions = false, db = new PGlite()) {
  await db.exec(`
    DROP TABLE IF EXISTS lms_quiz_questions, lms_quizzes, lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid references lms_modules, title text, content_body text);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid references lms_quizzes, question_text text,
      options jsonb, correct_index int, order_index int, points int, explanation text);`);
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
  await insert('lms_quizzes', [QUIZ, uuid(slugs.indexOf(QUIZ_COURSE))]);
  await insert('lms_quizzes', [uuid(902), other]);
  const ask = (id, quizId, q, order) =>
    insert('lms_quiz_questions', [
      id,
      quizId,
      q.text,
      JSON.stringify(plainOptions ? q.options : q.options.map((text) => ({ text }))),
      q.correct,
      order,
      1,
      q.why,
    ]);
  for (const [i, q] of quiz.entries()) {
    await ask(uuid(600 + i), QUIZ, q[side], i);
    await ask(uuid(700 + i), uuid(902), q.from, i);
  }
  return db;
}
/** Every row of every table, so a change anywhere shows. */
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

expect(
  '18 names the reviewed passages and their modules',
  rows.map((r) => [r.ref, r.slug, r.module]),
  TARGETS
);
expect(
  '19 is the exact inverse of 18',
  passages(back).reverse(),
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);
// Files 10 and 14 run first. A passage they already replace would no longer be there for 18 to find.
const EARLIER = [
  ['db/ops/write/10-lesson-safety-corrections.sql', 20],
  ['db/ops/write/14-lesson-safety-corrections-set-2.sql', 23],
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
  '18 leaves alone every passage an earlier file has already corrected',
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
expect(
  '18 changes one quiz question',
  quiz.map((q) => q.ref),
  ['E3']
);
expect(
  '19 restores the question',
  questionPairs(back),
  quiz.map((q) => ({ ref: q.ref, from: q.to, to: q.from }))
);
expect(
  'the quiz file in the repository matches the new questions',
  quiz.map((q) => {
    const saved = seedFile.quizzes[0].questions.find((x) => x.questionText === q.to.text);
    return (
      saved && {
        text: saved.questionText,
        options: saved.options,
        correct: saved.correctIndex,
        why: saved.explanation,
      }
    );
  }),
  quiz.map((q) => q.to)
);
for (const [name, sql] of [
  ['18', fwd],
  ['19', back],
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
expect('18 runs', await run(db, fwd), 'ran');
expect('18 changes its passages and questions and nothing else', (await snapshot(db)) === after);
expect('18 a second time stops', await run(db, fwd), 'stopped');
expect('the second run saved nothing', (await snapshot(db)) === after);
expect('19 runs', await run(db, back), 'ran');
expect('19 restores everything exactly', (await snapshot(db)) === before);
expect('19 a second time stops', await run(db, back), 'stopped');
expect('the second undo saved nothing', (await snapshot(db)) === before);
const plain = await seed('from', true);
expect(
  '18 also accepts options stored as plain text',
  [await run(plain, fwd), (await snapshot(plain)) === after],
  ['ran', false]
);

// Each state below must stop the run and leave every row as it was.
// One database is refilled for each state, because starting a new one each time is slow.
const shared = new PGlite();
const refuses = async (label, sql, side, change, params) => {
  const target = await seed(side, false, shared);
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
  ['18', fwd, 'from', 'to'],
  ['19', back, 'to', 'from'],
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
  for (const i of quiz.keys())
    for (const [state, set] of [
      ['wording', "question_text = 'edited'"],
      ['options', `options = '[{"text":"a"},{"text":"b"}]'`],
      ['answer', 'correct_index = 0'],
      ['explanation', 'explanation = NULL'],
    ])
      await refuses(
        `${name} stops when question ${i + 1} has a different ${state}`,
        sql,
        side,
        `UPDATE lms_quiz_questions SET ${set} WHERE id = $1`,
        [uuid(600 + i)]
      );
}

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
