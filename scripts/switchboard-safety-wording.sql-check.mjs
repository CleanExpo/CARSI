// Proves db/ops/write/16 and 17 (switchboard wording) on an embedded Postgres before they reach
// carsi-db. Run: node scripts/switchboard-safety-wording.sql-check.mjs  (exits 1 on any failure)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const SLUG = 'water-damage-restoration-fundamentals';
// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const QUIZZES = ['618e4230-aa48-4ed6-977b-2389f20971e2', 'e7798876-961d-4e4c-a2f0-f91ded4cc2d1'];

const fwd = readFileSync('db/ops/write/16-switchboard-safety-wording.sql', 'utf8');
const back = readFileSync('db/ops/write/17-revert-switchboard-safety-wording.sql', 'utf8');
const course = JSON.parse(readFileSync('data/seed/courses-catalog.json', 'utf8')).courses.find(
  (c) => c.slug === SLUG
);
const quizzes = JSON.parse(readFileSync(`data/seed/${SLUG}-quiz.json`, 'utf8')).quizzes;
// File 29 later replaces part of what 16 writes, and the repository holds the text as 29 leaves it. Put 29's changes
// back first, so 16 and 17 are tested against the wording they really meet.
const file29 = readFileSync('db/ops/write/29-switchboard-front-use.sql', 'utf8');
const T = String.raw`\$t\$([\s\S]*?)\$t\$`;
const [, sbFrom, sbTo] = file29.match(new RegExp(String.raw`\('SB1', '${SLUG}',\s*${T},\s*${T}\)`));
const [, whyTo] = file29.match(new RegExp(`SET explanation = ${T}`));
const [, whyFrom] = file29.match(new RegExp(`q\\.explanation = ${T}`));
const later = { lessons: 0, questions: 0 };
const latest = JSON.stringify([course, quizzes]);
for (const l of course.modules.flatMap((m) => m.lessons)) {
  later.lessons += l.contentBody.split(sbTo).length - 1;
  l.contentBody = l.contentBody.replace(sbTo, () => sbFrom);
}
for (const q of quizzes.flatMap((z) => z.questions))
  if (q.explanation === whyTo) {
    later.questions += 1;
    q.explanation = whyFrom;
  }
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

let failed = 0;
const expect = (label, ok) => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
};

/** The whole course and its quizzes after 16 and before 29. */
async function corrected() {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid references lms_modules, content_body text);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid references lms_quizzes,
      question_text text, options jsonb, correct_index integer, explanation text);
    INSERT INTO lms_courses VALUES ('${uuid(1)}', '${SLUG}'), ('${uuid(2)}', 'another-course');`);
  let n = 100;
  for (const m of course.modules) {
    const id = uuid((n += 1));
    await db.query('INSERT INTO lms_modules VALUES ($1, $2)', [id, uuid(1)]);
    for (const l of m.lessons) {
      await db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3)', [
        uuid((n += 1)),
        id,
        l.contentBody,
      ]);
    }
  }
  // Another course that holds the same text must not change.
  const lesson = course.modules[2].lessons[0].contentBody;
  await db.query('INSERT INTO lms_modules VALUES ($1, $2)', [uuid(2), uuid(2)]);
  await db.query('INSERT INTO lms_lessons VALUES ($1, $2, $3)', [uuid(2), uuid(2), lesson]);
  for (const z of quizzes) {
    await db.query('INSERT INTO lms_quizzes VALUES ($1, $2)', [z.quizId, uuid(1)]);
    for (const q of z.questions) {
      await db.query('INSERT INTO lms_quiz_questions VALUES ($1, $2, $3, $4, $5, $6)', [
        uuid((n += 1)),
        z.quizId,
        q.questionText,
        JSON.stringify(q.options.map((text) => ({ text }))),
        q.correctIndex,
        q.explanation,
      ]);
    }
  }
  return db;
}
const snapshot = async (db) =>
  JSON.stringify([
    (await db.query('SELECT * FROM lms_lessons ORDER BY id')).rows,
    (await db.query('SELECT * FROM lms_quiz_questions ORDER BY id')).rows,
  ]);
const run = async (db, sql) => {
  try {
    await db.transaction((tx) => tx.exec(sql));
    return '';
  } catch (err) {
    return String(err.message);
  }
};

const db = await corrected();
const after = await snapshot(db);
expect('16 refuses text that is already corrected', (await run(db, fwd)).includes('Stopped'));
expect('and leaves it alone', (await snapshot(db)) === after);

expect('17 restores the earlier wording', (await run(db, back)) === '');
const before = await snapshot(db);
expect('the earlier wording is the unsafe one', before.includes('confirm it is dead'));
const other = async () =>
  (await db.query('SELECT content_body FROM lms_lessons WHERE id = $1', [uuid(2)])).rows[0];
expect(
  'another course with the same text is untouched',
  (await other()).content_body === course.modules[2].lessons[0].contentBody
);

expect('16 applies to the earlier wording', (await run(db, fwd)) === '');
expect('and gives exactly the text that 29 starts from', (await snapshot(db)) === after);
expect(
  '29 has replaced one passage and one explanation here',
  later.lessons === 1 && later.questions === 1
);

// Then run 29 itself. It also changes four other courses, so give each the passage it looks for.
const chain = await corrected();
const others = [
  ...file29.matchAll(new RegExp(String.raw`\('SB[2-5]', '([a-z0-9-]+)',\s*${T},`, 'g')),
];
for (const [i, [, slug, text]] of others.entries()) {
  const id = uuid(900 + i);
  await chain.query('INSERT INTO lms_courses VALUES ($1, $2)', [id, slug]);
  await chain.query('INSERT INTO lms_modules VALUES ($1, $1)', [id]);
  await chain.query('INSERT INTO lms_lessons VALUES ($1, $1, $2)', [id, text]);
}
expect(
  '29 runs on the text that 16 leaves',
  others.length === 4 && (await run(chain, file29)) === ''
);
const held = {
  lessons: (
    await chain.query(
      'SELECT l.content_body AS t FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id WHERE m.course_id = $1 ORDER BY l.id',
      [uuid(1)]
    )
  ).rows.map((r) => r.t),
  why: (await chain.query('SELECT explanation AS t FROM lms_quiz_questions ORDER BY id')).rows.map(
    (r) => r.t
  ),
};
const [seedCourse, seedQuizzes] = JSON.parse(latest);
expect(
  'and ends at exactly the text in this repository',
  JSON.stringify(held) ===
    JSON.stringify({
      lessons: seedCourse.modules.flatMap((m) => m.lessons.map((l) => l.contentBody)),
      why: seedQuizzes.flatMap((z) => z.questions.map((q) => q.explanation)),
    })
);

const changed = (a, b) => {
  const [la, qa] = JSON.parse(a);
  const [lb, qb] = JSON.parse(b);
  return {
    lessons: la.filter((r, i) => r.content_body !== lb[i].content_body).length,
    questions: qa.filter((r, i) => JSON.stringify(r) !== JSON.stringify(qb[i])),
  };
};
const diff = changed(before, after);
expect('one lesson changes', diff.lessons === 1);
expect(
  'one question changes in each of the two quizzes',
  JSON.stringify(diff.questions.map((q) => q.quiz_id).sort()) ===
    JSON.stringify([...QUIZZES].sort())
);

for (const [label, sql] of [
  [
    'a missing passage',
    `UPDATE lms_lessons SET content_body = replace(content_body, 'You do not reach', 'Do not reach')`,
  ],
  [
    'an edited quiz answer',
    `UPDATE lms_quiz_questions SET explanation = 'edited' WHERE quiz_id = '${QUIZZES[1]}'`,
  ],
]) {
  const fresh = await corrected();
  await run(fresh, back);
  await fresh.exec(sql);
  const was = await snapshot(fresh);
  expect(`${label} stops the run`, (await run(fresh, fwd)).includes('Stopped'));
  expect(`${label} saves nothing`, (await snapshot(fresh)) === was);
}

// PGlite can leave its own exit code behind, so say the result plainly.
process.exit(failed ? 1 : 0);
