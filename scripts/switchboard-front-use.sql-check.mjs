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
  'every lesson that lets someone use the board stops them first when lightning is close',
  rows.filter((r) => r.to.startsWith('If you can hear thunder or see lightning')).map((r) => r.ref),
  ['SB1', 'SB2', 'SB3', 'SB4']
);
const board = rows.filter((r) => ['SB1', 'SB2', 'SB3', 'SB4'].includes(r.ref)).map((r) => r.to);
expect(
  'nobody resets a tripped breaker, and nobody unplugs anything after a trip',
  board.map((t) => [
    /Never reset a tripped circuit breaker on a switchboard\.|Never reset it yourself/.test(t),
    /reset the breaker|Unplug your machines|Never reset [^.,]* if /.test(t),
  ]),
  [1, 2, 3, 4].map(() => [true, false])
);
expect(
  'each passage says who can use the front of the board, and stops for an earthquake',
  board.map((t) => [
    t.includes('The same applies after an earthquake, or if the building has structural damage.'),
    t.includes(
      'your hands and footwear are dry, and you can reach the board without going through'
    ),
  ]),
  [1, 2, 3, 4].map(() => [true, true])
);
expect(
  'each passage asks what the whole board feeds, not one circuit, before anything is switched off',
  board.map((t) => [
    /ask what the (whole )?board feeds/.test(t),
    /ask what it feeds|switch a circuit off, ask/.test(t),
  ]),
  [1, 2, 3, 4].map(() => [true, false])
);
expect(
  'the approved wording is unchanged',
  createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 16),
  '40c2440d0df621b5'
);

const explanation = (sql, word) => sql.match(new RegExp(`${word} \\$t\\$([\\s\\S]*?)\\$t\\$`))?.[1];
const quiz = {
  id: '618e4230-aa48-4ed6-977b-2389f20971e2',
  text: 'There is standing water near a live 230 V power board. What do you do first?',
  from: explanation(go, 'q.explanation ='),
  to: explanation(go, 'SET explanation ='),
};
expect(
  '30 reverses the quiz explanation',
  [explanation(undo, 'q.explanation ='), explanation(undo, 'SET explanation =')],
  [quiz.to, quiz.from]
);
expect(
  'file 16 adds the old explanation',
  read('16-switchboard-safety-wording').includes(`$t$${quiz.from}$t$`)
);
const seeded = JSON.parse(
  readFileSync('data/seed/water-damage-restoration-fundamentals-quiz.json', 'utf8')
)
  .quizzes.flatMap((z) => z.questions)
  .find((q) => q.questionText === quiz.text);
expect('the seed quiz matches', [seeded.explanation, seeded.correctIndex], [quiz.to, 2]);
const answers = (sql) =>
  [...sql.match(/= ARRAY\[([\s\S]*?)\]\n/)[1].matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map((m) => m[1]);
expect(
  'the seed quiz has the same answers in the same order as 29 and 30',
  [answers(go), answers(undo)],
  [seeded.options, seeded.options]
);

const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const db = new PGlite();
async function seed() {
  await db.exec(`
    DROP TABLE IF EXISTS lms_quiz_questions, lms_quizzes, lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid, content_body text);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid, question_text text, correct_index int, explanation text, options jsonb);`);
  await db.query('INSERT INTO lms_quizzes VALUES ($1, $2)', [quiz.id, uuid(0)]);
  for (const [k, text] of [
    [900, quiz.text],
    [901, 'Another?'],
  ])
    await db.query('INSERT INTO lms_quiz_questions VALUES ($1, $2, $3, 2, $4, $5)', [
      uuid(k),
      quiz.id,
      text,
      quiz.from,
      JSON.stringify(seeded.options.map((text) => ({ text }))),
    ]);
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
  JSON.stringify([
    (await db.query('SELECT * FROM lms_lessons ORDER BY id')).rows,
    (await db.query('SELECT * FROM lms_quiz_questions ORDER BY id')).rows,
  ]);
const run = (sql) =>
  db.exec(sql).then(
    () => 'ran',
    (e) => (/^Stopped: .* Nothing was saved\.$/.test(e.message) ? 'stopped' : e.message)
  );

await seed();
const before = await snapshot();
const [lessons, questions] = JSON.parse(before);
const wanted = JSON.stringify([
  lessons.map((l, i) => {
    const r = rows[Math.floor(i / 2)];
    return r ? { ...l, content_body: l.content_body.replace(r.from, () => r.to) } : l;
  }),
  questions.map((q) => (q.question_text === quiz.text ? { ...q, explanation: quiz.to } : q)),
]);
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
for (const r of rows) {
  await seed();
  await run(go);
  const { affectedRows } = await db.query(
    `UPDATE lms_lessons SET content_body = replace(content_body, $1, $2)
     WHERE strpos(content_body, $1) > 0 AND module_id = $3`,
    [r.to, `${r.to} ${r.to}`, uuid(100 + rows.indexOf(r))]
  );
  const start = await snapshot();
  expect(
    `30 stops when the corrected ${r.ref} is there twice`,
    [affectedRows, await run(undo), (await snapshot()) === start],
    [1, 'stopped', true]
  );
}
for (const set of [
  "explanation = 'edited'",
  'correct_index = 1',
  "question_text = 'edited'",
  `options = jsonb_set(options, '{1,text}', '"edited"')`,
  'options = (SELECT jsonb_agg(v ORDER BY n DESC) FROM jsonb_array_elements(options) WITH ORDINALITY AS e(v, n))',
  "options = '{}'",
  'options = NULL',
]) {
  await seed();
  await db.query(`UPDATE lms_quiz_questions SET ${set} WHERE id = $1`, [uuid(900)]);
  const start = await snapshot();
  expect(
    `29 stops when the quiz question has ${set}`,
    [await run(go), (await snapshot()) === start],
    ['stopped', true]
  );
}
// An old and a corrected copy side by side would leave the undo stuck, so neither file may start.
for (const [n, first, sql, why] of [
  [29, null, go, quiz.to],
  [30, go, undo, quiz.from],
]) {
  await seed();
  if (first) await run(first);
  await db.query('INSERT INTO lms_quiz_questions VALUES ($1, $2, $3, 2, $4, $5)', [
    uuid(990),
    quiz.id,
    quiz.text,
    why,
    JSON.stringify(seeded.options),
  ]);
  const start = await snapshot();
  expect(
    `${n} stops when an old and a corrected copy of the question both exist`,
    [await run(sql), (await snapshot()) === start],
    ['stopped', true]
  );
}
await seed();
await db.query('DELETE FROM lms_courses WHERE slug = $1', [rows[0].slug]);
expect('29 stops when a course is missing', await run(go), 'stopped');

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
