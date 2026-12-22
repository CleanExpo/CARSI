// Legs AC-6f to AC-6k of the course-status suite, plus the one-field assertion legs a-e share.
// Imported by scripts/course-status.test.mjs; it registers its tests when imported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fixture, run, writeReceipt, runRec, prRec, gh, ghTable, alive, git, BRANCH, SLUG, PROV_FIELDS } from './harness.mjs';
import * as lock from '../../course-lock.mjs';

/** The line names `field` and none of the other provenance fields. */
export function exactlyOneField(line, field) {
  assert.ok(line.includes(field), `line does not name ${field}: ${line}`);
  for (const other of PROV_FIELDS) if (other !== field) assert.ok(!line.includes(other), `line names ${other} as well as ${field}: ${line}`);
}

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const claim = (f) => {
  const r = spawnSync(process.execPath, [path.join(f.repo, 'scripts', 'course-lock.mjs'), 'claim', SLUG, '--holder', 'me'], { cwd: f.repo, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
};

// ---- AC-6f: which CI run counts
const OTHER = 'b'.repeat(40);
const ci5 = (f, runs) => {
  gh(f, runs, [prRec(f)]);
  return run(f).steps[5];
};
test('AC-6f newer non-matching success plus older matching failure shows FAIL', (t) => {
  const f = fixture(t);
  const s = ci5(f, [runRec(f, { databaseId: 2, headSha: OTHER, createdAt: ago(1000) }), runRec(f, { databaseId: 1, conclusion: 'failure', createdAt: ago(100000) })]);
  assert.equal(s.state, 'FAIL', s.line);
});
test('AC-6f pull_request failed plus workflow_dispatch passed on HEAD shows FAIL', (t) => {
  const f = fixture(t);
  const s = ci5(f, [runRec(f, { databaseId: 1, event: 'pull_request', conclusion: 'failure' }), runRec(f, { databaseId: 2, event: 'workflow_dispatch' })]);
  assert.equal(s.state, 'FAIL', s.line);
});
test('AC-6f another workflow green on HEAD and no CI run shows NOT RUN', (t) => {
  const f = fixture(t);
  const s = ci5(f, [runRec(f, { workflowName: 'Deploy Preview' })]);
  assert.equal(s.state, 'NOT RUN', s.line);
});
test('AC-6f a skipped conclusion is not PASS', (t) => {
  const f = fixture(t);
  assert.notEqual(ci5(f, [runRec(f, { conclusion: 'skipped' })]).state, 'PASS');
});
test('AC-6f older failure plus newer success shows PASS', (t) => {
  const f = fixture(t);
  const s = ci5(f, [runRec(f, { databaseId: 1, conclusion: 'failure', createdAt: ago(100000) }), runRec(f, { databaseId: 2, createdAt: ago(1000) })]);
  assert.equal(s.state, 'PASS', s.line);
});
test('AC-6f older success plus newer in-progress is not PASS', (t) => {
  const f = fixture(t);
  const s = ci5(f, [runRec(f, { databaseId: 1, createdAt: ago(100000) }), runRec(f, { databaseId: 2, status: 'in_progress', conclusion: '', createdAt: ago(1000) })]);
  assert.equal(s.state, 'NOT RUN', s.line);
  assert.match(s.line, /in progress, run 2/);
});
test('AC-6f 25 unrelated runs plus the match still finds the match', (t) => {
  const f = fixture(t);
  const noise = Array.from({ length: 25 }, (_, i) => runRec(f, { databaseId: 100 + i, headSha: OTHER, conclusion: 'failure', createdAt: ago(1000 + i) }));
  assert.equal(ci5(f, [...noise, runRec(f, { databaseId: 1, createdAt: ago(500000) })]).state, 'PASS');
});

// ---- AC-6g: pushed
test('AC-6g upstream set to main shows FAIL naming it', (t) => {
  const f = fixture(t);
  git(f.repo, 'branch', '-u', 'origin/main');
  const s = run(f).steps[4];
  assert.equal(s.state, 'FAIL', s.line);
  assert.match(s.line, /origin\/main/);
});
test('AC-6g remote tip advanced by a second clone with a stale tracking ref is not PASS', (t) => {
  const f = fixture(t);
  const other = path.join(f.base, 'second');
  git(f.base, 'clone', '-q', f.bare, other);
  git(other, 'checkout', '-q', BRANCH);
  fs.writeFileSync(path.join(other, 'x.txt'), 'x');
  git(other, 'add', '-A');
  git(other, 'commit', '-q', '-m', 'second clone');
  git(other, 'push', '-q', 'origin', BRANCH);
  assert.equal(git(f.repo, 'rev-parse', `origin/${BRANCH}`), f.head(), 'precondition: the local tracking ref is stale');
  const s = run(f).steps[4];
  assert.notEqual(s.state, 'PASS', s.line);
});
test('AC-6g ls-remote equal to HEAD shows PASS', (t) => {
  const f = fixture(t);
  assert.equal(run(f).steps[4].state, 'PASS');
});

// ---- AC-6h: one deadline for every gh call
test('AC-6h two gh stubs sleeping 20 s give UNKNOWN for 5 and 6 inside 18 s, and the stubs are gone', async (t) => {
  const f = fixture(t);
  ghTable(f, { 'run list': { stdout: '[]', sleepMs: 20000 }, 'pr list': { stdout: '[]', sleepMs: 20000 } });
  const r = run(f);
  assert.equal(r.steps[5].state, 'UNKNOWN', r.out);
  assert.equal(r.steps[6].state, 'UNKNOWN', r.out);
  assert.ok(r.ms < 18000, `took ${r.ms} ms`);
  const calls = fs.readFileSync(path.join(f.stubDir, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(calls.length >= 2, 'the stub call log is empty or short');
  await new Promise((res) => setTimeout(res, 1500));
  for (const c of calls) assert.ok(!alive(c.pid), `stub pid ${c.pid} is still running`);
});
test('AC-6h a non-zero gh exit gives UNKNOWN', (t) => {
  const f = fixture(t);
  ghTable(f, { 'run list': { stdout: '', exit: 1 }, 'pr list': { stdout: '', exit: 1 } });
  const r = run(f);
  assert.equal(r.steps[5].state, 'UNKNOWN');
  assert.equal(r.steps[6].state, 'UNKNOWN');
});
test('AC-6h non-JSON gh output gives UNKNOWN', (t) => {
  const f = fixture(t);
  ghTable(f, { 'run list': { stdout: 'not json' }, 'pr list': { stdout: '<html>' } });
  const r = run(f);
  assert.equal(r.steps[5].state, 'UNKNOWN');
  assert.equal(r.steps[6].state, 'UNKNOWN');
});
test('AC-6h a PASS-shaped gh answer shows PASS for 5 and 6', (t) => {
  const f = fixture(t);
  gh(f, [runRec(f)], [prRec(f)]);
  const r = run(f);
  assert.equal(r.steps[5].state, 'PASS', r.out);
  assert.equal(r.steps[6].state, 'PASS', r.out);
});

// ---- AC-6i: --gate
const gate = (f, env) => run(f, [SLUG, '--gate'], env);
test('AC-6i --gate exits 0 with steps 1-3 PASS and gh missing', (t) => {
  const f = fixture(t);
  claim(f);
  writeReceipt(f);
  const r = gate(f, { COURSE_STATUS_GH: 'no-such-gh-binary-zz' });
  assert.equal(r.status, 0, r.out);
});
test('AC-6i --gate exits 1 naming step 3 when course inputs are dirty', (t) => {
  const f = fixture(t);
  claim(f);
  fs.writeFileSync(path.join(f.repo, 'data', 'courses', SLUG, 'a.md'), 'edited\n');
  writeReceipt(f);
  const r = gate(f);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /step 3/);
});
test('AC-6i --gate exits 1 naming step 2 when the receipt is unreadable', (t) => {
  const f = fixture(t);
  claim(f);
  fs.writeFileSync(writeReceipt(f), '{bad');
  const r = gate(f);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /step 2/);
});
test('AC-6i --gate exits 1 naming head_sha for a receipt written before a commit', (t) => {
  const f = fixture(t);
  claim(f);
  writeReceipt(f);
  git(f.repo, 'commit', '-q', '--allow-empty', '-m', 'after the doctor ran');
  const r = gate(f);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /head_sha/);
});
test('AC-6i --gate twin: doctor after the commit, HEAD ahead of origin, exits 0', (t) => {
  const f = fixture(t);
  claim(f);
  git(f.repo, 'commit', '-q', '--allow-empty', '-m', 'ahead of origin');
  writeReceipt(f);
  assert.equal(gate(f).status, 0);
});
test('AC-6i a plain run exits 0 even when every step fails', (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.repo, 'data', 'courses', SLUG, 'a.md'), 'edited\n');
  const r = run(f, [SLUG], { COURSE_STATUS_GH: 'no-such-gh-binary-zz' });
  assert.equal(r.status, 0, r.out);
  assert.notEqual(r.steps[3].state, 'PASS');
});

// ---- AC-6j: --released
test('AC-6j --released exits 1 naming step 5 while the newest ci.yml run is in progress', (t) => {
  const f = fixture(t);
  gh(f, [runRec(f, { status: 'in_progress', conclusion: '' })], [prRec(f)]);
  const r = run(f, [SLUG, '--released']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /step 5/);
});
test('AC-6j --released twin: the run completed and successful exits 0', (t) => {
  const f = fixture(t);
  gh(f, [runRec(f)], [prRec(f)]);
  const r = run(f, [SLUG, '--released']);
  assert.equal(r.status, 0, r.out);
});

// ---- AC-6k: the token never appears
test('AC-6k the token written by a real course:lock claim never appears in status output', (t) => {
  const f = fixture(t);
  claim(f);
  const token = fs.readFileSync(lock.tokenFilePath(SLUG, f.repo), 'utf8').trim();
  assert.match(token, /^[0-9a-f]{32}$/);
  gh(f, [runRec(f)], [prRec(f)]);
  for (const args of [[SLUG], [SLUG, '--gate'], [SLUG, '--released']]) {
    const r = run(f, args);
    assert.ok(!r.stdout.includes(token) && !r.stderr.includes(token), `token printed by ${args.join(' ')}`);
    assert.equal(r.steps[1].state, 'PASS', 'the claim must be visible as held-by-me or the check proves nothing');
    assert.match(r.steps[1].detail, /held by me/);
  }
});

// ---- AC-6l: an expired lock I still hold is not PASS (GP-809 ruled round, 08/12/2026)
// An expired lock can be stolen by another builder (course-lock.mjs steal), so it does not prove the course is mine.
test('AC-6l an expired lock that I still hold shows STALE, never PASS, and the gate refuses it', (t) => {
  const f = fixture(t);
  claim(f);
  const file = path.join(lock.lockDir(f.repo), `${SLUG}.json`);
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(Date.parse(rec.expires_at) > Date.now(), 'a fresh claim must start unexpired or the leg proves nothing');
  writeReceipt(f);
  const noGh = { COURSE_STATUS_GH: 'no-such-gh-binary-zz' };
  let r = run(f, [SLUG], noGh);
  assert.equal(r.steps[1].state, 'PASS', 'an unexpired lock I hold is PASS');
  assert.equal(run(f, [SLUG, '--gate'], noGh).status, 0, 'the gate must pass before expiry or its refusal below proves nothing');
  rec.expires_at = ago(60000);
  fs.writeFileSync(file, JSON.stringify(rec));
  assert.equal(lock.lockStateFor(f.repo, SLUG).state, 'held-by-me', 'the token still matches, so the lock is still mine');
  r = run(f, [SLUG], noGh);
  assert.equal(r.steps[1].state, 'STALE', `expired lock reported as: ${r.steps[1].line}`);
  assert.match(r.steps[1].detail, /expired/);
  assert.match(r.steps[1].detail, /renew/);
  const g = run(f, [SLUG, '--gate'], noGh);
  assert.notEqual(g.status, 0, `the gate passed with an expired lock: ${g.out}`);
});
