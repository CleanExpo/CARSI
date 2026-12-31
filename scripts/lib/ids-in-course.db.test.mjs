/**
 * A quiz or lesson file that names one course while its ids sit in another must be refused before
 * anything is written. Runs each real script against a real database with a mismatched file, and
 * checks the rows afterwards. The control is the same script with the right course.
 *
 * Needs a disposable database with the catalogue seeded, and skips LOUDLY without one:
 *   DATABASE_URL=postgresql://... node scripts/lib/ids-in-course.db.test.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { notLocalReason } from './local-database-only.mjs';

const url = process.env.DATABASE_URL;
if (!url) {
  console.log('SKIPPED (not a pass): DATABASE_URL is unset, so no database was exercised.');
  process.exit(0);
}
const reason = notLocalReason(url);
if (reason) {
  console.error(`refusing: ${reason}. This test writes, so it needs a throwaway database.`);
  process.exit(1);
}

const sql = (q) =>
  execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-tAc', q], { encoding: 'utf8' }).trim();
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n${detail}`}`);
  if (!ok) failed += 1;
};
const run = (script, args, env = {}) => {
  const r = spawnSync(process.execPath, ['--import', 'tsx', join('scripts', script), ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};

const HELD = 'introduction-to-porous-materials-drying';
const heldId = sql(`SELECT id FROM lms_courses WHERE slug = '${HELD}'`);
if (!heldId) {
  console.error(`No course "${HELD}": seed the catalogue first.`);
  process.exit(1);
}
const dir = mkdtempSync(join(tmpdir(), 'ids-in-course-'));
const made = [];
let putBack = () => {};
const REFUSED = /already belong to another course\. NOTHING was written/;
/** Puts a quiz with this id in the held course, as if a file had borrowed the id. */
const placeQuiz = (id) => {
  made.push(id);
  sql(
    `INSERT INTO lms_quizzes (id, course_id, title, pass_percentage, attempts_allowed) VALUES ('${id}', '${heldId}', 'held', 80, 3)
     ON CONFLICT (id) DO UPDATE SET course_id = EXCLUDED.course_id, title = 'held'`
  );
};
const quizNow = (id) =>
  sql(`SELECT c.slug || '|' || q.title || '|' || (SELECT count(*) FROM lms_quiz_questions x WHERE x.quiz_id = q.id)
       FROM lms_quizzes q JOIN lms_courses c ON c.id = q.course_id WHERE q.id = '${id}'`);

try {
  const other = sql(`SELECT slug FROM lms_courses WHERE slug <> '${HELD}' ORDER BY slug LIMIT 1`);
  const taken = randomUUID();
  placeQuiz(taken);
  const quizzes = (quizId) => [
    {
      quizId,
      title: 'new',
      passPercentage: 80,
      attemptsAllowed: 3,
      questions: [{ questionText: 'Q', options: ['a', 'b'], correctIndex: 0 }],
    },
  ];
  // A good file first, so the refusal must come before the first file is written too.
  const good = randomUUID();
  made.push(good);
  writeFileSync(
    join(dir, 'a.quizzes.json'),
    JSON.stringify({ courseSlug: other, quizzes: quizzes(good) })
  );
  writeFileSync(
    join(dir, 'b.quizzes.json'),
    JSON.stringify({ courseSlug: other, quizzes: quizzes(taken) })
  );
  const bad = run('seed-assessment-draft.ts', [`--dir=${dir}`]);
  check(
    'seed-assessment-draft.ts refuses a quiz id from another course',
    bad.code === 1 && REFUSED.test(bad.out),
    bad.out
  );
  check('  and leaves that quiz as it was', quizNow(taken) === `${HELD}|held|0`, quizNow(taken));
  check('  and writes no other file of the batch', quizNow(good) === '', quizNow(good));
  const right = run('seed-assessment-draft.ts', [`--file=${join(dir, 'a.quizzes.json')}`]);
  check(
    '  control: the right course is written',
    right.code === 0 && quizNow(good) === `${other}|new|1`,
    right.out
  );

  for (const [script, file] of [
    ['seed-commercial-floor-care-quiz.ts', 'commercial-floor-care-quiz.json'],
    ['seed-floor-care-quizzes.ts', 'floor-care-quizzes.json'],
    ['seed-h5-bird-flu-quiz.ts', 'h5-bird-flu-quiz.json'],
  ]) {
    const data = JSON.parse(readFileSync(join('data/seed', file), 'utf8'));
    made.push(...data.quizzes.map((q) => q.quizId));
    const last = data.quizzes.at(-1).quizId;
    placeQuiz(last);
    const no = run(script, []);
    check(
      `${script} refuses a quiz id from another course`,
      no.code === 1 && REFUSED.test(no.out),
      no.out
    );
    check('  and leaves that quiz as it was', quizNow(last) === `${HELD}|held|0`, quizNow(last));
    sql(`DELETE FROM lms_quizzes WHERE id = '${last}'`);
    const yes = run(script, []);
    check(
      '  control: it runs when no id is taken',
      yes.code === 0 && quizNow(last).startsWith(`${data.courseSlug}|`),
      yes.out
    );
  }

  // The other two write under a module and to a practical assessment.
  const first = JSON.parse(readFileSync('data/seed/courses-catalog.json', 'utf8')).courses[0];
  const mod = first.modules[0].id;
  const modHome = sql(`SELECT course_id FROM lms_modules WHERE id = '${mod}'`);
  putBack = () => sql(`UPDATE lms_modules SET course_id = '${modHome}' WHERE id = '${mod}'`);
  sql(`UPDATE lms_modules SET course_id = '${heldId}' WHERE id = '${mod}'`);
  const lessonsIn = () =>
    sql(
      `SELECT md5(string_agg(l::text, '' ORDER BY id)) FROM lms_lessons l WHERE module_id = '${mod}'`
    );
  const lessonsBefore = lessonsIn();
  const e2e = run('seed-e2e-user.ts', []);
  check(
    'seed-e2e-user.ts refuses a module from another course',
    e2e.code === 1 && REFUSED.test(e2e.out),
    e2e.out
  );
  check('  and leaves its lessons as they were', lessonsIn() === lessonsBefore);
  putBack();
  const e2eYes = run('seed-e2e-user.ts', []);
  check('  control: the right course is written', e2eYes.code === 0, e2eYes.out);

  const practical = JSON.parse(readFileSync('data/seed/ccw-truckmount-assessment.json', 'utf8'));
  const aid = practical.assessment.id;
  putBack = () => sql(`DELETE FROM lms_practical_assessments WHERE id = '${aid}'`);
  putBack();
  sql(
    `INSERT INTO lms_practical_assessments (id, course_id, title, instructions) VALUES ('${aid}', '${heldId}', 'held', 'held')`
  );
  const ccw = run('seed-ccw-truckmount-assessment.ts', []);
  check(
    'seed-ccw-truckmount-assessment.ts refuses an assessment from another course',
    ccw.code === 1 && REFUSED.test(ccw.out),
    ccw.out
  );
  check(
    '  and leaves it as it was',
    sql(
      `SELECT title FROM lms_practical_assessments WHERE id = '${aid}' AND course_id = '${heldId}'`
    ) === 'held'
  );
  putBack();
  const ccwYes = run('seed-ccw-truckmount-assessment.ts', []);
  check('  control: the right course is written', ccwYes.code === 0, ccwYes.out);

  // The narration script pays for a voice, so every key is made up and it is never told to spend,
  // and only the refusal is run. Its brief file is fixed, so the lesson is moved to the held course.
  const brief = JSON.parse(readFileSync('data/voice/course-voice-briefs.json', 'utf8')).briefs[0];
  const lesson = brief.lessonId;
  const home = sql(`SELECT module_id FROM lms_lessons WHERE id = '${lesson}'`);
  if (!home) throw new Error(`lesson ${lesson} is not in this database: seed the catalogue first`);
  const inHeld = sql(`SELECT id FROM lms_modules WHERE course_id = '${heldId}' LIMIT 1`);
  putBack = () => sql(`UPDATE lms_lessons SET module_id = '${home}' WHERE id = '${lesson}'`);
  sql(`UPDATE lms_lessons SET module_id = '${inHeld}' WHERE id = '${lesson}'`);
  const before = sql(`SELECT md5(l::text) FROM lms_lessons l WHERE id = '${lesson}'`);
  const keys = {
    ELEVENLABS_API_KEY: 'made-up',
    ELEVENLABS_VOICE_ID: 'made-up',
    CLOUDINARY_CLOUD_NAME: 'made-up',
    CLOUDINARY_API_KEY: 'made-up',
    CLOUDINARY_API_SECRET: 'made-up',
  };
  const voiceArgs = [
    '--generate',
    '--persist=db',
    '--force',
    '--limit=1',
    `--slug=${brief.courseSlug}`,
  ];
  const voice = run('generate-course-voiceover.ts', voiceArgs, keys);
  check(
    'generate-course-voiceover.ts refuses a lesson from another course, before asking to spend',
    REFUSED.test(voice.out) && voice.code === 1 && !/About to synthesise/.test(voice.out),
    voice.out
  );
  check(
    '  and leaves that lesson as it was',
    sql(`SELECT md5(l::text) FROM lms_lessons l WHERE id = '${lesson}'`) === before
  );
  putBack();
  // Control: with the lesson back home the script reaches the spend question, and stops there.
  const asked = run('generate-course-voiceover.ts', voiceArgs, keys);
  check(
    '  control: the right course reaches the spend question',
    /About to synthesise/.test(asked.out) && /pass --yes/.test(asked.out),
    asked.out
  );
} finally {
  putBack();
  sql(`DELETE FROM lms_quizzes WHERE id IN (${made.map((id) => `'${id}'`).join(',')})`);
  rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
