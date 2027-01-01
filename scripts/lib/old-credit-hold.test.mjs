// Run: node --test scripts/lib/old-credit-hold.test.mjs
// No database is touched: the address cannot exist, and the refusal comes first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { oldCreditEnds, requireIdsInCourse, requireSaved } from './old-credit-hold.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { approvals } = JSON.parse(readFileSync(join(root, 'data/seed/cec-approvals.json'), 'utf8'));
const HELD = [
  'introduction-to-porous-materials-drying',
  'introduction-to-drying-techniques-and-equipment',
  'introduction-to-mould-identification-and-remediation',
  'introduction-to-psychrometry-and-the-drying-process',
];
const folders = [];
const tempFolder = () => {
  folders.push(mkdtempSync(join(tmpdir(), 'old-credit-')));
  return folders.at(-1);
};
after(() => folders.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const emptyEnv = join(tempFolder(), 'empty.env');
writeFileSync(emptyEnv, '');

// No key for a paid or outside service reaches a script under test.
const NO_KEYS = { ELEVENLABS_API_KEY: '', CLOUDINARY_URL: '', CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' };

/** Runs a loader with its clock set, so the test gives the same answer on any day. */
function run(script, args, at, databaseUrl = 'postgresql://u:x@old-credit-test.invalid:1/none') {
  const clock =
    `const R = Date; const at = R.parse('${at}');` +
    'globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };';
  const r = spawnSync(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(clock)}`, '--import', 'tsx', join(root, 'scripts', script), ...args],
    { cwd: root, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...NO_KEYS, DATABASE_URL: databaseUrl, DOTENV_CONFIG_PATH: emptyEnv } }
  );
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

/**
 * The script went on to open its database, so the hold let it through. Without this, a script that
 * stopped for some other reason would look the same as one the hold let through.
 */
const reachedDatabase = (r, host = 'old-credit-test.invalid') => {
  assert.doesNotMatch(r.out, /still earns IICRC credit/);
  assert.ok(r.out.includes(`Can't reach database server at ${host}`), r.out);
};

/** The hold stopped the script, and stopped it before it opened its database. */
const refusedFirst = (r) => {
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /still earns IICRC credit[\s\S]*2027-01-03/);
  assert.doesNotMatch(r.out, /Can't reach database server/);
};

test('the four rewritten courses are held until 00:00 UTC on 3 January 2027, and not after', () => {
  for (const slug of HELD) {
    assert.equal(oldCreditEnds(approvals, slug, new Date('2027-01-02T23:59:59Z')), '2027-01-03', slug);
    assert.equal(oldCreditEnds(approvals, ` ${slug.toUpperCase()} `, new Date('2027-01-02T23:59:59Z')), '2027-01-03');
    assert.equal(oldCreditEnds(approvals, slug, new Date('2027-01-03T00:00:00Z')), null, slug);
  }
});

test('an approved course, an unknown course and a course with no old approval are not held', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  assert.equal(oldCreditEnds(approvals, 'introduction-to-structural-drying-concepts', now), null);
  assert.equal(oldCreditEnds(approvals, 'no-such-course', now), null);
  assert.equal(oldCreditEnds([{ slug: 'a', status: 'not_submitted' }], 'a', now), null);
});

test('the last end date counts, and an unreadable date holds the course', () => {
  const now = new Date('2027-01-05T00:00:00Z');
  const entry = (...ends) => [{ slug: 'a', status: 'submitted', priorPeriods: ends.map((expiresAt) => ({ expiresAt })) }];
  assert.equal(oldCreditEnds(entry('2024-01-01', '2027-02-01'), 'a', now), '2027-02-01');
  assert.equal(oldCreditEnds(entry('soon'), 'a', now), 'soon');
  for (const odd of ['2020-1-3', '2020-02-30']) assert.equal(oldCreditEnds(entry(odd), 'a', now), odd);
  for (const missing of [undefined, null, '', '  ', ['2020-01-03']]) {
    assert.equal(oldCreditEnds(entry(missing), 'a', now), 'an unknown date', JSON.stringify(missing));
    assert.equal(oldCreditEnds(entry('2024-01-01', missing), 'a', now), 'an unknown date');
  }
});

test('a course listed twice is held whichever entry comes first', () => {
  const twice = [{ slug: 'a', status: 'not_submitted' }, { slug: 'a', status: 'not_submitted', priorPeriods: [{ expiresAt: '2027-01-03' }] }];
  for (const order of [twice, [...twice].reverse()]) {
    assert.equal(oldCreditEnds(order, 'a', new Date('2026-12-31T00:00:00Z')), '2027-01-03');
  }
});

test('a new approval lifts the hold only once it has started, and an unreadable list holds the course', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const approved = (approvedAt) => [{ slug: 'a', status: 'approved', approvedAt, priorPeriods: [{ expiresAt: '2027-01-03' }] }];
  assert.equal(oldCreditEnds(approved('2026-12-31'), 'a', now), null);
  for (const start of ['2027-01-01', '', null, undefined, 'soon', '2026-2-3', ['2020-01-03']]) {
    assert.equal(oldCreditEnds(approved(start), 'a', now), '2027-01-03', String(start));
  }
  for (const odd of [{}, 'soon', 7, true, [], [null], ['2020-01-01']]) {
    assert.equal(oldCreditEnds([{ slug: 'a', status: 'not_submitted', priorPeriods: odd }], 'a', now), 'an unknown date', JSON.stringify(odd));
  }
});

/** Any script that names a lesson, module, quiz, question or practical assessment table, nests one in another write, uses a shared writer or lesson SQL, or deletes a course. */
const LESSON_CONTENT =
  /lms(Lesson|Module|Quiz|QuizQuestion)\b|\b(modules|lessons|quizzes|questions)\s*:\s*\{\s*(create|update|upsert|connectOrCreate|connect|disconnect|delete|set)|lmsCourse\s*\.\s*delete|lmsPracticalAssessment|lms_(lessons|modules|quiz)|(DELETE\s+FROM|TRUNCATE)[^;]{0,40}lms_courses|writeQuizQuestions|runQuizSeed|seedQuizzesFile|applyOptimizedCourseDraft|applyKnowledgeCheck|admin-courses-service['"]/i;

/** Any write to a course, because lessons can be nested in one by way of a variable. */
const WRITES_COURSE = /lmsCourse\s*\.\s*(create|update|upsert)/;

/** Scripts that can load a held course. Each is run below, before and after the end date. */
const RUN_BELOW = [
  'generate-demo-videos.ts',
  'import-course-safe.ts',
  'seed-all-quizzes.ts',
  'seed-assessment-draft.ts',
  'seed-courses-catalog.ts',
  'seed-phase2-pathways-quizzes.ts',
  'strip-ai-vendor-references-from-lms.ts',
  'strip-ai-writing-from-courses.ts',
];
/** Scripts whose courses are fixed in the script or its data file. None is held today, so running one would show nothing: that each calls the hold is checked, but not that it does so first. */
const FIXED_COURSES = [
  'attach-cec-knowledge-checks.ts',
  'cleanup-placeholder-seed-courses.ts',
  'delete-wp-duplicate-monitoring-course.ts',
  'generate-course-voiceover.ts',
  'seed-ccw-truckmount-assessment.ts',
  'seed-commercial-floor-care-quiz.ts',
  'seed-e2e-user.ts',
  'seed-floor-care-quizzes.ts',
  'seed-h5-bird-flu-quiz.ts',
];

/** Scripts that write a course's own fields and no lesson or quiz. Read one before listing it here. */
const NO_LESSONS = [
  'clear-unapproved-cec-hours.ts',
  'gate-onboarding-course-off-free.ts',
  'generate-course-thumbnails.ts',
  'publish-voiced-trailers.ts',
  'seed-ccw-2day-course.ts',
  'seed-course-cec-hours.ts',
  'set-wp-export-courses-draft.ts',
];
/** Scripts that call the id check. This shows the call is there; the tests of requireIdsInCourse and requireSaved show what it does. */
const WRITE_BY_ID = [
  'generate-course-voiceover.ts',
  'seed-assessment-draft.ts',
  'seed-ccw-truckmount-assessment.ts',
  'seed-commercial-floor-care-quiz.ts',
  'seed-e2e-user.ts',
  'seed-floor-care-quizzes.ts',
  'seed-h5-bird-flu-quiz.ts',
];

/**
 * Catches a new script that writes course content in one of the ways the two patterns above know. It does
 * not prove the order inside a script. For RUN_BELOW the runs further down do that, by showing the
 * script refuses before it opens its database.
 */
test('every script that can write lessons or quizzes calls the hold, or runs only on this computer', () => {
  const files = readdirSync(join(root, 'scripts'), { recursive: true })
    .map(String)
    .filter((f) => /\.(ts|mts|mjs|cjs|js|py|sh|sql)$/.test(f) && !/\.(test|sql-check)\.|(^|\/)test_/.test(f));
  // Without comments, so neither a table named in one nor a commented-out hold counts.
  const read = (f) => readFileSync(join(root, 'scripts', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*(\/\/|#).*$/gm, '');
  const touching = files.filter((f) => f !== 'lib/old-credit-hold.mjs' && (LESSON_CONTENT.test(read(f)) || WRITES_COURSE.test(read(f))));
  // local-database-only.test.mjs runs each of these and shows it stops on any other database.
  const heldBack = touching.filter((f) => !/^\s*(if \(!dryRun\) )?requireLocalDatabase\(\);/m.test(read(f)));
  // A new script lands here until a person puts it in one of the lists.
  assert.deepEqual(heldBack.sort(), [...RUN_BELOW, ...FIXED_COURSES, ...NO_LESSONS].sort());
  assert.deepEqual(NO_LESSONS.filter((f) => LESSON_CONTENT.test(read(f))), []);
  assert.deepEqual(heldBack.filter((f) => !NO_LESSONS.includes(f) && !/\brequireOldCreditEnded\((?!\s*\)|\[\s*\])/.test(read(f))), []);
  assert.deepEqual(heldBack.filter((f) => /\bawait requireIdsInCourse\(/.test(read(f))), WRITE_BY_ID);
  // Outside the transaction, a faulty second file would leave the first one written.
  assert.match(read('seed-assessment-draft.ts'), /\$transaction\(\s*async \(tx\) =>[\s\S]*await seedFile\(tx, /);
  assert.match(read('seed-assessment-draft.ts'), /await writeQuizQuestions\(db, /);
  // The voice script only updates a lesson. Each of the others puts a row under a course by id.
  assert.deepEqual(heldBack.filter((f) => /where: \{ id: [\w.]+, courseId: \w+\.id \}(?:(?!await)[\s\S])*?\n {2,4}\}\);\s+requireSaved\(saved, /.test(read(f))), WRITE_BY_ID.filter((f) => f !== 'generate-course-voiceover.ts'));
});

/** A database that holds these rows and fails the test if anything is written. */
function fakeDb({ quizzes = {}, lessons = {} }) {
  const rows = (all, shape) => ({
    findMany: async ({ where }) => where.id.in.filter((id) => all[id]).map((id) => ({ id, ...shape(all[id]) })),
  });
  return { lmsQuiz: rows(quizzes, (slug) => ({ course: { slug } })), lmsLesson: rows(lessons, (slug) => ({ module: { course: { slug } } })) };
}

test('an id that belongs to another course is refused; its own course and a new id are not', async (t) => {
  const db = fakeDb({ quizzes: { q1: HELD[0], q2: 'other' }, lessons: { l1: HELD[0] } });
  t.mock.method(process, 'exit', () => { throw new Error('exit'); });
  const said = t.mock.method(console, 'error', () => {});
  await requireIdsInCourse(db, [{ slug: 'other', quizIds: ['q2', 'new'] }, { slug: HELD[0], quizIds: ['q1'], lessonIds: ['l1'] }]);
  await assert.rejects(requireIdsInCourse(db, [{ slug: 'a', quizIds: ['new'] }, { slug: 'b', quizIds: ['new'] }]), /exit/);
  assert.match(said.mock.calls.at(-1).arguments[0], /new: given to both a and b/);
  await assert.rejects(requireIdsInCourse(db, [{ slug: 'Other', quizIds: ['q2'] }]), /exit/); // another course: names are exact
  for (const bad of [{ slug: 'other', quizIds: ['q2', 'q1'] }, { slug: 'other', lessonIds: ['l1'] }]) {
    await assert.rejects(requireIdsInCourse(db, [{ slug: 'other', quizIds: ['q2'] }, bad]), /exit/);
    assert.match(said.mock.calls.at(-1).arguments[0], new RegExp(`belong to another course[\\s\\S]*in ${HELD[0]}, not other`));
  }
});

test('a lesson that must already exist is refused when it does not', async (t) => {
  t.mock.method(process, 'exit', () => { throw new Error('exit'); });
  const said = t.mock.method(console, 'error', () => {});
  const db = fakeDb({ lessons: { l1: 'a' } });
  await requireIdsInCourse(db, [{ slug: 'a', savedLessonIds: ['l1'], lessonIds: ['new'] }]);
  await assert.rejects(requireIdsInCourse(db, [{ slug: 'a', savedLessonIds: ['l1', 'gone'] }]), /exit/);
  assert.match(said.mock.calls.at(-1).arguments[0], /lesson gone: not in this database/);
});

test('a write that changed nothing, because the id is now in another course, stops the script', () => {
  assert.throws(() => requireSaved(null, 'q1'), /q1 now belongs to another course/);
  requireSaved({ id: 'q1' }, 'q1');
});

test('a quiz file for a held course is stopped, wherever it is, even beside one that is not held', () => {
  const dir = tempFolder();
  writeFileSync(join(dir, 'a.quizzes.json'), JSON.stringify({ courseSlug: 'no-such-course', quizzes: [] }));
  writeFileSync(join(dir, 'b.quizzes.json'), JSON.stringify({ courseSlug: HELD[1].toUpperCase(), quizzes: [] }));
  for (const arg of [`--dir=${dir}`, `--file=${join(dir, 'b.quizzes.json')}`]) {
    refusedFirst(run('seed-assessment-draft.ts', [arg], '2027-01-02T23:59:59Z'));
    reachedDatabase(run('seed-assessment-draft.ts', [arg], '2027-01-03T00:00:00Z'));
  }
});

test('seed-all-quizzes.ts says what is wrong with its arguments before it mentions the hold', () => {
  for (const args of [[], ['--slug=a', '--all'], ['--nope']]) {
    const r = run('seed-all-quizzes.ts', args, '2027-01-01T00:00:00Z');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /Refusing to run|not both|Unknown argument/);
    assert.doesNotMatch(r.out, /still earns IICRC credit/);
  }
});

test('generate-demo-videos.ts --persist stops before it uploads or writes a lesson', () => {
  const args = ['--upload', '--persist', '--yes'];
  refusedFirst(run('generate-demo-videos.ts', args, '2027-01-02T23:59:59Z'));
  const after = run('generate-demo-videos.ts', args, '2027-01-03T00:00:00Z');
  assert.doesNotMatch(after.out, /still earns IICRC credit/);
  assert.match(after.out, /Cloudinary is not configured/);
});

const slug = `--slug=${HELD[0]}`;
for (const [script, args] of [
  ['import-course-safe.ts', [slug, '--apply']],
  ['import-course-safe.ts', ['--all', '--apply']],
  ['seed-courses-catalog.ts', [slug, '--legacy-destructive-replace']],
  ['seed-all-quizzes.ts', [slug, '--allow-draft']],
  ['seed-all-quizzes.ts', ['--all']],
  ['seed-phase2-pathways-quizzes.ts', []],
  ['strip-ai-writing-from-courses.ts', []],
  ['strip-ai-writing-from-courses.ts', [slug]],
  ['strip-ai-vendor-references-from-lms.ts', []],
]) {
  test(`${script} ${args.join(' ')} refuses before the end date and gets past this check after it`, () => {
    refusedFirst(run(script, args, '2027-01-02T23:59:59Z'));
    reachedDatabase(run(script, args, '2027-01-03T00:00:00Z'));
  });
}

test('a database on this computer is exempt, so tests can load every course', () => {
  const local = 'postgresql://u:x@127.0.0.1:1/none';
  for (const [script, args] of [
    ['import-course-safe.ts', [slug, '--apply']],
    ['import-course-safe.ts', ['--all', '--apply']],
    ['seed-all-quizzes.ts', ['--all']],
  ]) {
    reachedDatabase(run(script, args, '2027-01-01T00:00:00Z', local), '127.0.0.1:1');
  }
});
