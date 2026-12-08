// Tests for scripts/course-status.mjs (Course Build v2, piece B, AC-6a-l).
// Run: node --test scripts/course-status.test.mjs
// COURSE_STATUS_UNDER_TEST points the suite at another script: the red run uses
// fixtures/course-status/pass-everywhere-stub.mjs. The last leg proves each group has a leg that
// fails against it. Legs f-l are in fixtures/course-status/legs-release.mjs (same TAP run).
import './fixtures/course-doctor/spaced-tmp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixture, run, writeReceipt, prov, PROV_FIELDS, SLUG, doctor } from './fixtures/course-status/harness.mjs';
import { exactlyOneField } from './fixtures/course-status/legs-release.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---- AC-6a: STALE names exactly one field
for (const field of PROV_FIELDS) {
  test(`AC-6a STALE names only ${field}`, (t) => {
    const f = fixture(t);
    writeReceipt(f, { [field]: field === 'worktree' ? 'c:/somewhere/else' : 'f'.repeat(64) });
    const s = run(f).steps[2];
    assert.equal(s.state, 'STALE', s.line);
    exactlyOneField(s.line, field);
  });
}
test('AC-6a STALE names a missing field', (t) => {
  const f = fixture(t);
  writeReceipt(f, { tools_sha256: undefined });
  const s = run(f).steps[2];
  assert.equal(s.state, 'STALE', s.line);
  exactlyOneField(s.line, 'tools_sha256');
});
test('AC-6a green twin: every field equal shows PASS', (t) => {
  const f = fixture(t);
  writeReceipt(f);
  assert.equal(run(f).steps[2].state, 'PASS');
});

// ---- AC-6b: RUNNING and other results are NOT RUN
const startedAgo = (ms) => new Date(Date.now() - ms).toISOString();
test('AC-6b RUNNING receipt of the real shape shows NOT RUN with started_at and host', (t) => {
  const f = fixture(t);
  const p = prov(f);
  writeReceipt(f, { result: 'RUNNING', started_at: startedAgo(10000), host: 'other-box', worktree: p.worktree, head_sha: p.head_sha, ci_sha256: p.ci_sha256, exclusions_sha256: p.exclusions_sha256, tools_sha256: undefined, course_tree_hash: undefined, ran_at: undefined });
  const s = run(f).steps[2];
  assert.equal(s.state, 'NOT RUN', s.line);
  assert.match(s.line, /started \d{4}-\d\d-\d\dT/);
  assert.match(s.line, /other-box/);
});
test('AC-6b RUNNING receipt whose hashes all match still shows NOT RUN', (t) => {
  const f = fixture(t);
  writeReceipt(f, { result: 'RUNNING', started_at: startedAgo(10000) });
  assert.equal(run(f).steps[2].state, 'NOT RUN');
});
test('AC-6b abandoned run is printed for this host past the limit', (t) => {
  const f = fixture(t);
  const limit = doctor.PER_CHECK_TIMEOUT_MS * doctor.receiptProvenance(f.repo, SLUG).ci_checks_run;
  writeReceipt(f, { result: 'RUNNING', started_at: startedAgo(limit + 60000), host: os.hostname() });
  assert.match(run(f).steps[2].line, /abandoned run/);
});
test('AC-6b no abandoned run for this host under the limit', (t) => {
  const f = fixture(t);
  writeReceipt(f, { result: 'RUNNING', started_at: startedAgo(10000), host: os.hostname() });
  assert.doesNotMatch(run(f).steps[2].line, /abandoned run/);
});
test('AC-6b no abandoned run for another host past the limit', (t) => {
  const f = fixture(t);
  const limit = doctor.PER_CHECK_TIMEOUT_MS * doctor.receiptProvenance(f.repo, SLUG).ci_checks_run;
  writeReceipt(f, { result: 'RUNNING', started_at: startedAgo(limit + 60000), host: 'some-other-host' });
  assert.doesNotMatch(run(f).steps[2].line, /abandoned run/);
});
test('AC-6b result SKIP is never PASS', (t) => {
  const f = fixture(t);
  writeReceipt(f, { result: 'SKIP' });
  assert.equal(run(f).steps[2].state, 'NOT RUN');
});
test('AC-6b empty receipt file is never PASS', (t) => {
  const f = fixture(t);
  fs.writeFileSync(writeReceipt(f), '');
  const s = run(f).steps[2];
  assert.notEqual(s.state, 'PASS');
  assert.equal(s.state, 'UNKNOWN');
});

// ---- AC-6c: absent against unreadable
test('AC-6c absent receipt shows NOT RUN', (t) => {
  const f = fixture(t);
  assert.equal(run(f).steps[2].state, 'NOT RUN');
});
test('AC-6c receipt path is a directory: UNKNOWN, and the other five lines still print', (t) => {
  const f = fixture(t);
  fs.mkdirSync(doctor.receiptPath(f.repo, SLUG), { recursive: true });
  const r = run(f);
  assert.equal(r.steps[2].state, 'UNKNOWN', r.out);
  for (const n of [1, 3, 4, 5, 6]) assert.ok(r.steps[n], `step ${n} line missing:\n${r.out}`);
});
test('AC-6c invalid JSON: UNKNOWN with the error line, other steps still print', (t) => {
  const f = fixture(t);
  fs.writeFileSync(writeReceipt(f), '{not json');
  const r = run(f);
  assert.equal(r.steps[2].state, 'UNKNOWN');
  assert.match(r.steps[2].detail, /JSON/i);
  assert.equal(Object.keys(r.steps).length, 6, r.out);
});

// ---- AC-6d: no course inputs
test('AC-6d no course folder and a clean worktree: UNKNOWN for steps 2 and 3, never PASS', (t) => {
  const f = fixture(t, { course: false });
  const r = run(f);
  assert.equal(r.steps[2].state, 'UNKNOWN', r.out);
  assert.equal(r.steps[3].state, 'UNKNOWN', r.out);
  assert.match(r.steps[3].detail, /no course inputs for zz-course/);
});
test('AC-6d green twin: one course file gives step 3 PASS', (t) => {
  const f = fixture(t);
  assert.equal(run(f).steps[3].state, 'PASS');
});
test('AC-6d a committed course file that was deleted makes step 3 FAIL, naming it', (t) => {
  const f = fixture(t);
  const rel = `data/courses/${SLUG}/lost.json`;
  fs.writeFileSync(path.join(f.repo, rel), '{}\n');
  const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: f.repo, encoding: 'utf8' });
  assert.equal(g('add', '--', rel).status, 0);
  assert.equal(g('commit', '-q', '-m', 'add lost.json').status, 0);
  fs.rmSync(path.join(f.repo, rel));
  const s = run(f).steps[3];
  assert.equal(s.state, 'FAIL', s.line);
  assert.match(s.detail, /lost\.json/);
});

// ---- AC-6e: FAIL receipt
test('AC-6e FAIL receipt with matching fields shows FAIL', (t) => {
  const f = fixture(t);
  writeReceipt(f, { result: 'FAIL' });
  assert.equal(run(f).steps[2].state, 'FAIL');
});
test('AC-6e FAIL receipt with one differing field shows STALE', (t) => {
  const f = fixture(t);
  writeReceipt(f, { result: 'FAIL', ci_sha256: 'a'.repeat(64) });
  assert.equal(run(f).steps[2].state, 'STALE');
});

// ---- the red run: against the PASS-everywhere stub each group has a failing leg
test('AC-6 meta: the PASS-everywhere stub fails every group of legs', { timeout: 1500000 }, () => {
  if (process.env.COURSE_STATUS_META_CHILD) return;
  const stub = path.join(HERE, 'fixtures', 'course-status', 'pass-everywhere-stub.mjs');
  // NODE_TEST_CONTEXT marks a process started by the test runner; left in place, a nested `node --test` runs the file as a plain script and prints no results.
  const env = { ...process.env, COURSE_STATUS_UNDER_TEST: stub, COURSE_STATUS_META_CHILD: '1' };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', fileURLToPath(import.meta.url)], {
    encoding: 'utf8',
    env,
    maxBuffer: 64 * 1024 * 1024,
  });
  const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (AC-6[a-l])\b/gm)].map((m) => m[1]);
  assert.notEqual(r.status, 0, 'the suite passed against a stub that prints PASS everywhere');
  for (const g of 'abcdefghijkl') assert.ok(failed.includes(`AC-6${g}`), `no leg of group AC-6${g} failed against the stub; failed groups: ${[...new Set(failed)].join(' ')}`);
});
