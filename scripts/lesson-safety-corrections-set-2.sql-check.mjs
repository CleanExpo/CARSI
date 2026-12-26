// Proves db/ops/write/14 and 15 (lesson safety corrections, set 2) on an embedded Postgres before they
// reach carsi-db. Run: node scripts/lesson-safety-corrections-set-2.sql-check.mjs  (exits 1 on any failure)
import { readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

const QUIZ_COURSE = 'introduction-to-monitoring-air-quality-on-the-job-site';
const QUIZ = 'd3da3b01-a1f6-4f56-8231-eba1be0d8389';
// Written out here, not read from the SQL, so a wrong target in both files cannot pass.
const TARGETS = [
  [
    'C1',
    'introduction-to-monitoring-air-quality-on-the-job-site',
    '8981ea93-acec-4b00-9c96-d29cf21bd00d',
  ],
  [
    'C1',
    'introduction-to-monitoring-air-quality-on-the-job-site',
    'b93f1ce9-2b8b-40e7-b061-7e0998a6138a',
  ],
  [
    'C2',
    'introduction-to-monitoring-air-quality-on-the-job-site',
    'e87b42d6-d5e0-416f-b0e2-6aaa0b8f6067',
  ],
  [
    'C3',
    'introduction-to-controlled-environment-drying-methods',
    'e312ddc7-539c-4252-8911-8f80a1a07254',
  ],
  ['C3', 'introduction-to-advanced-structural-drying', 'f3030e59-331a-47f2-8080-445dec41c7a2'],
  ['C3', 'structural-drying-core', '29978ac0-0295-41f4-b8e8-4f6028c9b809'],
  ['C3', 'structural-drying-core', '29978ac0-0295-41f4-b8e8-4f6028c9b809'],
  [
    'C4',
    'introduction-to-smoke-and-soot-damage-restoration',
    'd9e831c3-ace0-421b-bca7-cca769346bd7',
  ],
  [
    'C4',
    'introduction-to-smoke-and-soot-damage-restoration',
    'd9e831c3-ace0-421b-bca7-cca769346bd7',
  ],
  [
    'C4',
    'air-quality-and-odour-identification-and-deodorisation-essentials',
    '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2',
  ],
  [
    'C4',
    'air-quality-and-odour-identification-and-deodorisation-essentials',
    '9bb584bc-cebc-4475-bab6-7032514612e5',
  ],
  [
    'C5',
    'introduction-to-monitoring-air-quality-on-the-job-site',
    'b93f1ce9-2b8b-40e7-b061-7e0998a6138a',
  ],
  [
    'C5',
    'introduction-to-monitoring-air-quality-on-the-job-site',
    '1e0d2b09-a813-406d-b1df-e5f244d34f1c',
  ],
  [
    'C5',
    'documenting-and-reporting-air-quality-improvements',
    '6b072785-6d9f-42bd-8eb3-85c747964818',
  ],
  [
    'C5',
    'documenting-and-reporting-air-quality-improvements',
    '9371f8d1-bed6-4705-bc3c-5d44fa752393',
  ],
  ['C5', 'introduction-to-asbestos-asbestos-awareness', 'd35a7cb4-3689-4fcf-9704-7b39b53eae34'],
  ['C5', 'introduction-to-asbestos-asbestos-awareness', '134cb284-dca1-450a-bc43-5f5047f90940'],
  ['C5', 'introduction-to-asbestos-asbestos-awareness', '134cb284-dca1-450a-bc43-5f5047f90940'],
  ['C5', 'introduction-to-asbestos-asbestos-awareness', 'deeb495f-9b42-4c75-aecb-95d4b9ef392d'],
  ['C5', 'introduction-to-asbestos-asbestos-awareness', 'deeb495f-9b42-4c75-aecb-95d4b9ef392d'],
  [
    'C5',
    'introduction-to-water-damage-marketing-and-sales',
    '5fd44d3d-2f5f-4fd2-8fa7-927899aa6a92',
  ],
  ['C5', 'safe-work-method-statements-swms-course', '77808e55-660d-4126-9c5d-948416bc601f'],
  ['C5', 'safe-work-method-statements-swms-course', '0501619a-bbf6-4271-acae-caee541fa670'],
];

const fwd = readFileSync('db/ops/write/14-lesson-safety-corrections-set-2.sql', 'utf8');
const back = readFileSync('db/ops/write/15-revert-lesson-safety-corrections-set-2.sql', 'utf8');
const seedFile = JSON.parse(readFileSync(`data/seed/${QUIZ_COURSE}-quiz.json`, 'utf8'));

const passages = (sql) =>
  [
    ...sql.matchAll(
      /\(\s*'(C\d)',\s*'([a-z0-9-]+)',\s*'([0-9a-f-]{36})'::uuid,\s*\$t\$([\s\S]*?)\$t\$,\s*\$t\$([\s\S]*?)\$t\$\)/g
    ),
  ].map(([, ref, slug, module, from, to]) => ({ ref, slug, module, from, to }));
const questionPairs = (sql) =>
  [
    ...sql.matchAll(
      /\('(C\d)',\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$,\s*\$t\$([^$]*)\$t\$,\s*ARRAY\[([^\]]*)\], (\d), \$t\$([^$]*)\$t\$\)/g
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

const DESCRIBED = 'introduction-to-applied-structural-drying';
const sentence = {
  from: 'produce monitoring and documentation records that meet IICRC and insurance requirements.',
  to: 'produce clear monitoring and documentation records for insurers and clients.',
};
const TRUCK = 'ccw-carsi-truckmount-operations';
// The study cards of two truck-mount lessons, as the course file in the repository holds them now.
const CARDS = [
  {
    lesson: 'e3b20003-0e5c-4b8a-9d3e-7a6f2c9b1d53',
    from: ['30 ppm CO as an 8-hour TWA, reducing to 20 ppm effective 2026 (Safe Work Australia).'],
    to: ['20 ppm CO as an 8-hour TWA, since 1 December 2026 (Safe Work Australia).'],
  },
  {
    lesson: 'e3b20007-0e5c-4b8a-9d3e-7a6f2c9b1d57',
    from: [
      'The current CO exposure standard value — 30 ppm, reducing to 20 ppm in 2026 — and',
      'state the AU exposure standard (30 → 20 ppm)',
    ],
    to: [
      'The current CO exposure standard value — 20 ppm as an 8-hour TWA — and',
      'state the AU exposure standard (20 ppm)',
    ],
  },
];
const deck = (card, side) =>
  JSON.stringify([
    {
      kind: 'flashcards',
      cards: card[side].map((t) => ({ front: 'The "limit"?', back: `Before ${t} after.` })),
    },
  ]);
const slugs = [...new Set(TARGETS.map((t) => t[1])), DESCRIBED];
const modules = [...new Set(TARGETS.map((t) => t[2]))];
const uuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lessonOf = (module) => uuid(500 + modules.indexOf(module));
const body = (module, side) =>
  `<p>Start.</p>${rows
    .filter((r) => r.module === module)
    .map((r) => `<p>Before ${r[side]} after.</p>`)
    .join('')}<p>End.</p>`;

/** A fresh database holding the courses, the quiz, and an unrelated course and question. */
async function seed(
  side = 'from',
  plainOptions = false,
  db = new PGlite(),
  cardSides = [side, side]
) {
  await db.exec(`
    DROP TABLE IF EXISTS lms_quiz_questions, lms_quizzes, lms_lessons, lms_modules, lms_courses;
    CREATE TABLE lms_courses (id uuid primary key, slug text unique, description text);
    CREATE TABLE lms_modules (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_lessons (id uuid primary key, module_id uuid references lms_modules, title text, content_body text, resources jsonb);
    CREATE TABLE lms_quizzes (id uuid primary key, course_id uuid references lms_courses);
    CREATE TABLE lms_quiz_questions (id uuid primary key, quiz_id uuid references lms_quizzes, question_text text,
      options jsonb, correct_index int, order_index int, points int, explanation text);`);
  const insert = (table, values) =>
    db.query(
      `INSERT INTO ${table} VALUES (${values.map((_, i) => `$${i + 1}`).join(',')})`,
      values
    );
  for (const [i, slug] of [...slugs, 'another-course'].entries())
    await insert('lms_courses', [
      uuid(i),
      slug,
      `You will ${slug === DESCRIBED ? sentence[side] : sentence.from} More.`,
    ]);
  for (const moduleId of modules) {
    const slug = TARGETS.find((t) => t[2] === moduleId)[1];
    await insert('lms_modules', [moduleId, uuid(slugs.indexOf(slug))]);
    await insert('lms_lessons', [lessonOf(moduleId), moduleId, 'Lesson', body(moduleId, side)]);
  }
  // The same old words in another course must be left alone.
  const other = uuid(slugs.length);
  await insert('lms_modules', [uuid(900), other]);
  await insert('lms_lessons', [uuid(901), uuid(900), 'Unrelated', rows[0].from]);
  await insert('lms_courses', [uuid(910), TRUCK, 'Truck']);
  for (const [i, card] of CARDS.entries()) {
    await insert('lms_modules', [uuid(911 + i), uuid(910)]);
    await insert('lms_lessons', [
      card.lesson,
      uuid(911 + i),
      'Unit',
      'x',
      deck(card, cardSides[i]),
    ]);
  }
  // Another lesson of the same course with the old words, which no file names.
  await insert('lms_lessons', [uuid(920), uuid(911), 'Other', 'x', deck(CARDS[0], 'from')]);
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
  '14 names the reviewed passages and their modules',
  rows.map((r) => [r.ref, r.slug, r.module]),
  TARGETS
);
expect(
  '15 is the exact inverse of 14',
  passages(back).reverse(),
  rows.map((r) => ({ ...r, from: r.to, to: r.from }))
);
expect(
  '14 changes one quiz question',
  quiz.map((q) => q.ref),
  ['C1']
);
expect(
  '15 restores the question',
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
  ['14', fwd],
  ['15', back],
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
// The undo never touches the study cards, so they stay corrected.
const undone = await snapshot(await seed('from', false, new PGlite(), ['to', 'to']));
const db = await seed();
expect('14 runs', await run(db, fwd), 'ran');
expect('14 changes its passages and questions and nothing else', (await snapshot(db)) === after);
expect('14 a second time stops', await run(db, fwd), 'stopped');
expect('the second run saved nothing', (await snapshot(db)) === after);
expect('15 runs', await run(db, back), 'ran');
expect('15 restores everything but the study cards', (await snapshot(db)) === undone);
expect('15 a second time stops', await run(db, back), 'stopped');
expect('the second undo saved nothing', (await snapshot(db)) === undone);
expect('15 does not name the study cards', /resources =|e3b2000/.test(back), false);
// Cards that were already right before 14 must still be right after 14 and its undo.
for (const sides of [
  ['to', 'to'],
  ['to', 'from'],
  ['from', 'to'],
]) {
  const mixed = await seed('from', false, new PGlite(), sides);
  expect(
    `14 then 15 leave the study cards right when they start ${sides.join(' and ')}`,
    [await run(mixed, fwd), await run(mixed, back), (await snapshot(mixed)) === undone],
    ['ran', 'ran', true]
  );
}
// The live cards may be missing or already different: the run must go on and leave them alone.
for (const [label, value] of [
  ['are missing', null],
  ['say something else', '[{"kind":"flashcards","cards":[]}]'],
]) {
  const other = await seed();
  await other.query('UPDATE lms_lessons SET resources = $1 WHERE id = ANY($2)', [
    value,
    CARDS.map((c) => c.lesson),
  ]);
  const held = async () =>
    JSON.stringify(
      (
        await other.query('SELECT id, resources FROM lms_lessons WHERE id = ANY($1) ORDER BY id', [
          CARDS.map((c) => c.lesson),
        ])
      ).rows
    );
  const start = await held();
  expect(
    `14 runs and leaves the study cards alone when they ${label}`,
    [await run(other, fwd), (await held()) === start],
    ['ran', true]
  );
}
const catalogue = JSON.parse(readFileSync('data/seed/courses-catalog.json', 'utf8'));
const truckLessons = (catalogue.courses ?? catalogue)
  .find((c) => c.slug === TRUCK)
  .modules.flatMap((m) => m.lessons);
for (const card of CARDS) {
  const text = truckLessons
    .find((l) => l.id === card.lesson)
    .resources.flatMap((x) => (x.cards ?? []).map((c) => c.back))
    .join('\n');
  expect(
    `the study cards in the repository match for lesson ${card.lesson.slice(0, 8)}`,
    [card.to.every((t) => text.includes(t)), /\b30\b[^.]{0,30}ppm/.test(text)],
    [true, false]
  );
}
const plain = await seed('from', true);
expect(
  '14 also accepts options stored as plain text',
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
  ['14', fwd, 'from', 'to'],
  ['15', back, 'to', 'from'],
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
    'INSERT INTO lms_lessons (id, module_id, title, content_body) VALUES ($1, $2, $3, $4)',
    [uuid(903), last, 'Second', 'x']
  );
  await refuses(
    `${name} stops when a lesson is empty`,
    sql,
    side,
    'UPDATE lms_lessons SET content_body = NULL WHERE id = $1',
    [lessonOf(last)]
  );
  for (const [state, text] of [
    ['was edited', 'edited'],
    ['is there twice', `${sentence[side]} ${sentence[side]}`],
    ['is there with its replacement', `${sentence[side]} ${sentence[to]}`],
  ])
    await refuses(
      `${name} stops when the description sentence ${state}`,
      sql,
      side,
      'UPDATE lms_courses SET description = $2 WHERE slug = $1',
      [DESCRIBED, text]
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
