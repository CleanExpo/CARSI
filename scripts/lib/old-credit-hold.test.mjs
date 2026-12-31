// Run: node --test scripts/lib/old-credit-hold.test.mjs
// No database is touched: the address cannot exist, and the refusal comes first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { oldCreditEnds } from './old-credit-hold.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { approvals } = JSON.parse(readFileSync(join(root, 'data/seed/cec-approvals.json'), 'utf8'));
const HELD = [
  'introduction-to-porous-materials-drying',
  'introduction-to-drying-techniques-and-equipment',
  'introduction-to-mould-identification-and-remediation',
  'introduction-to-psychrometry-and-the-drying-process',
];
const emptyEnv = join(mkdtempSync(join(tmpdir(), 'old-credit-')), 'empty.env');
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
  for (const missing of [undefined, null, '', '  ']) {
    assert.equal(oldCreditEnds(entry(missing), 'a', now), 'an unknown date', JSON.stringify(missing));
    assert.equal(oldCreditEnds(entry('2024-01-01', missing), 'a', now), 'an unknown date');
  }
});

/** Any way a script here reaches lessons or quizzes: Prisma, a nested write, a shared writer, SQL. */
const TOUCHES_LESSONS =
  /lms(Lesson|Module|Quiz|QuizQuestion)\b|\b(modules|lessons|quizzes): *\{\s*(create|update|upsert|connectOrCreate|delete|set)|lms_(lessons|modules|quiz)|writeQuizQuestions|runQuizSeed|seedQuizzesFile|applyOptimizedCourseDraft|applyKnowledgeCheck|admin-courses-service['"]/;

test('every script that can write lessons or quizzes calls the hold, or runs only on this computer', () => {
  const files = readdirSync(join(root, 'scripts'), { recursive: true })
    .map(String)
    .filter((f) => /\.(ts|mts|mjs|cjs|js|py|sh)$/.test(f) && !/\.(test|sql-check)\.|(^|\/)test_/.test(f));
  // Without block comments, so a commented-out hold does not count.
  const read = (f) => readFileSync(join(root, 'scripts', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const touching = files.filter((f) => TOUCHES_LESSONS.test(read(f)));
  assert.ok(touching.length >= 25, `found only ${touching.length} scripts, so this check may be broken`);
  const open = touching.filter(
    (f) => !/^\s*(if \(.*\) )?require(OldCreditEnded\((?!\s*\[?\s*\]?\s*\))|LocalDatabase\()/m.test(read(f))
  );
  assert.deepEqual(open, []);
});

test('a quiz file for a held course is stopped, wherever it is, even beside one that is not held', () => {
  const dir = mkdtempSync(join(tmpdir(), 'old-credit-quizzes-'));
  writeFileSync(join(dir, 'a.quizzes.json'), JSON.stringify({ courseSlug: 'no-such-course', quizzes: [] }));
  writeFileSync(join(dir, 'b.quizzes.json'), JSON.stringify({ courseSlug: HELD[1].toUpperCase(), quizzes: [] }));
  for (const arg of [`--dir=${dir}`, `--file=${join(dir, 'b.quizzes.json')}`]) {
    const before = run('seed-assessment-draft.ts', [arg], '2027-01-02T23:59:59Z');
    assert.equal(before.code, 1, before.out);
    assert.match(before.out, /still earns IICRC credit[\s\S]*2027-01-03/);
    const after = run('seed-assessment-draft.ts', [arg], '2027-01-03T00:00:00Z');
    assert.doesNotMatch(after.out, /still earns IICRC credit/);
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
  const before = run('generate-demo-videos.ts', args, '2027-01-02T23:59:59Z');
  assert.equal(before.code, 1, before.out);
  assert.match(before.out, /still earns IICRC credit/);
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
    const before = run(script, args, '2027-01-02T23:59:59Z');
    assert.equal(before.code, 1, before.out);
    assert.match(before.out, /still earns IICRC credit[\s\S]*2027-01-03/);
    const after = run(script, args, '2027-01-03T00:00:00Z');
    assert.doesNotMatch(after.out, /still earns IICRC credit/);
    assert.match(after.out, /old-credit-test\.invalid|reach database|ENOTFOUND|EAI_AGAIN|P1001|not found|DatabaseNotReachable/i, after.out);
  });
}

test('a database on this computer is exempt, so tests can load every course', () => {
  const r = run('import-course-safe.ts', [slug, '--apply'], '2027-01-01T00:00:00Z', 'postgresql://u:x@127.0.0.1:1/none');
  assert.doesNotMatch(r.out, /still earns IICRC credit/);
});
