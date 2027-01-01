// Run: node --test scripts/lib/old-credit-hold.test.mjs
// No database is touched: the address cannot exist, and the refusal comes first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

/** Runs a loader with its clock set, so the test gives the same answer on any day. */
function run(script, args, at, databaseUrl = 'postgresql://u:x@old-credit-test.invalid:1/none') {
  const clock =
    `const R = Date; const at = R.parse('${at}');` +
    'globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };';
  const r = spawnSync(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(clock)}`, '--import', 'tsx', join(root, 'scripts', script), ...args],
    { cwd: root, encoding: 'utf8', timeout: 60_000, env: { ...process.env, DATABASE_URL: databaseUrl, DOTENV_CONFIG_PATH: emptyEnv } }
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
  assert.equal(oldCreditEnds(entry(undefined), 'a', now), 'an unknown date');
});

const slug = `--slug=${HELD[0]}`;
for (const [script, args] of [
  ['import-course-safe.ts', [slug, '--apply']],
  ['import-course-safe.ts', ['--all', '--apply']],
  ['seed-courses-catalog.ts', [slug, '--legacy-destructive-replace']],
  ['seed-all-quizzes.ts', [slug]],
  ['seed-all-quizzes.ts', ['--all']],
]) {
  test(`${script} ${args[0]} refuses before the end date and gets past this check after it`, () => {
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
