// Guard: release-slug quiz catalogue alignment (see scripts/check-course-quiz-catalog.ts).
// Run: node --test scripts/check-course-quiz-catalog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/check-course-quiz-catalog.ts');

function runCheck(extraArgs = []) {
  return spawnSync('npx', ['tsx', script, ...extraArgs], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('carpet-cleaning-fundamentals passes quiz catalog alignment', () => {
  const r = runCheck(['--slug=carpet-cleaning-fundamentals']);
  assert.equal(r.status, 0, (r.stderr || r.stdout).trim());
});

test('psychrometry and asthma pass quiz catalog alignment', () => {
  for (const slug of [
    'psychrometry-building-science-for-drying',
    'asthma-and-allergy-course',
  ]) {
    const r = runCheck([`--slug=${slug}`]);
    assert.equal(r.status, 0, `${slug}: ${(r.stderr || r.stdout).trim()}`);
  }
});

test('Level 2 pilot stays blocked until quiz file is approved', () => {
  const r = runCheck(['--slug=level-2-mould-remediation-30ee3492']);
  assert.notEqual(r.status, 0);
  assert.match((r.stderr || r.stdout).toLowerCase(), /draft|sign-off/);
});

test('full release set exits non-zero while Level 2 quiz is draft', () => {
  const r = runCheck();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /level-2-mould-remediation-30ee3492/);
});