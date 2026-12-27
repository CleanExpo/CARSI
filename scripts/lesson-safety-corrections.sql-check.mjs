// Proves db/ops/write/10 and 11 (lesson safety corrections) on an embedded Postgres before they
// reach carsi-db. Run: node scripts/lesson-safety-corrections.sql-check.mjs  (exits 1 on any failure)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const ODOUR = 'introduction-to-odour-control-and-removal-techniques';
const QUIZ = '61e24fdc-ef54-4939-beb1-00427602e8c7';
// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const TARGETS = [
  ['A1', ODOUR, '64e74cc1-f754-4767-af3c-bde62a2a3cbf'],
  ['A1', ODOUR, 'c51e715d-6e1a-43b7-bfa8-6b4e44b39127'],
  ['A2', ODOUR, '8090a191-9da3-42f3-bee5-d0d3d633ce4e'],
  [
    'A3',
    'air-quality-and-odour-identification-and-deodorisation-essentials',
    '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2',
  ],
  [
    'A4',
    'air-quality-and-odour-identification-and-deodorisation-essentials',
    '43517c6e-f8ad-495f-9fe3-4b9d277c79b7',
  ],
  [
    'A4',
    'air-quality-and-odour-identification-and-deodorisation-essentials',
    '79813770-73c4-4d4f-940e-6780a3995dd9',
  ],
  ['A4', ODOUR, '64e74cc1-f754-4767-af3c-bde62a2a3cbf'],
  [
    'A4',
    'introduction-to-advanced-drying-equipment-and-methods',
    'cb3e515c-c007-4280-ac6d-2a3718f5325c',
  ],
  [
    'A5',
    'moisture-mould-and-indoor-air-quality-understanding-the-link',
    '0a67bac3-6c38-40ec-90f4-14486bb5752a',
  ],
  [
    'A6',
    'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
    '0cc5cb1d-762b-4897-b09d-d7199aebcd75',
  ],
  [
    'A7',
    'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
    'f506cfac-d0a8-45f9-9690-fca03c5ae797',
  ],
  [
    'A7',
    'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
    'f506cfac-d0a8-45f9-9690-fca03c5ae797',
  ],
  [
    'A7',
    'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
    '3949cf07-784c-41c3-9585-27085912a39b',
  ],
  [
    'A8',
    'moisture-mould-and-indoor-air-quality-understanding-the-link',
    'c41d6e6e-bd47-4f9f-b918-340b4e3aee4c',
  ],
  [
    'A8',
    'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies',
    '7f4a3d5b-10a1-40bc-a4b3-dcdd51b70738',
  ],
  [
    'B1',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    'de1d9387-64b4-4faf-ae35-c45f478a265b',
  ],
  [
    'B2',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    '5d5d9853-f8b4-4058-b6fa-882d8c91b400',
  ],
  [
    'B2',
    'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
    '5d5d9853-f8b4-4058-b6fa-882d8c91b400',
  ],
  [
    'B3',
    'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies',
    '44040b84-83d9-4042-9b13-4a8875622f23',
  ],
  [
    'B4',
    'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
    '2735b2fa-2bac-4276-a54a-acf6a59a83f8',
  ],
];

const fwd = readFileSync('db/ops/write/10-lesson-safety-corrections.sql', 'utf8');
const back = readFileSync('db/ops/write/11-revert-lesson-safety-corrections.sql', 'utf8');
const seedFile = JSON.parse(readFileSync(`data/seed/${ODOUR}-quiz.json`, 'utf8'));

const passages = (sql) =>
  [
    ...sql.matchAll(
      /\(\s*'([AB]\d)',\s*'([a-z0-9-]+)',\s*'([0-9a-f-]{36})'::uuid,\s*\$t\$([\s\S]*?)\$t\$,\s*\$t\$([\s\S]*?)\$t\$\)/g
    ),
  ].map(([, ref, slug, module, from, to]) => ({ ref, slug, module, from, to }));
const questionPairs = (sql) =>
  [
    ...sql.matchAll(
      /\('(A\d)',\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$,\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$\)/g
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

/** A fresh database holding the seven courses, the quiz, and an unrelated course and question. */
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
  await insert('lms_quizzes', [QUIZ, uuid(slugs.indexOf(ODOUR))]);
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
  '10 names the reviewed passages and their modules',
  rows.map((r) => [r.ref, r.slug, r.module]),
  TARGETS
);
expect(
  '11 is the exact inverse of 10',
  passages(back).reverse(),
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);
expect(
  '10 changes two quiz questions',
  quiz.map((q) => q.ref),
  ['A4', 'A1']
);
expect(
  '11 restores both questions',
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
  ['10', fwd],
  ['11', back],
]) {
  const lock = sql.search(/PERFORM 1 FROM lms_courses[^;]*FOR UPDATE;/);
  expect(
    `${name} locks the courses before any lesson`,
    lock > 0 && lock < sql.indexOf('FROM lms_lessons')
  );
  expect(
    `${name} locks all seven courses`,
    slugs.every((s) => sql.slice(lock, sql.indexOf('FOR UPDATE;', lock)).includes(`'${s}'`))
  );
}

const before = await snapshot(await seed('from'));
const after = await snapshot(await seed('to'));
const db = await seed();
expect('10 runs', await run(db, fwd), 'ran');
expect('10 changes its passages and questions and nothing else', (await snapshot(db)) === after);
expect('10 a second time stops', await run(db, fwd), 'stopped');
expect('the second run saved nothing', (await snapshot(db)) === after);
expect('11 runs', await run(db, back), 'ran');
expect('11 restores everything exactly', (await snapshot(db)) === before);
expect('11 a second time stops', await run(db, back), 'stopped');
expect('the second undo saved nothing', (await snapshot(db)) === before);
const plain = await seed('from', true);
expect(
  '10 also accepts options stored as plain text',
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
  ['10', fwd, 'from', 'to'],
  ['11', back, 'to', 'from'],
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
