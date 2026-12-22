// Tests for the release runbook in .claude/skills/carsi-course-production/SKILL.md (Course Build v2, piece B, AC-8a-d).
// Run: node --test scripts/course-runbook.test.mjs
import './fixtures/course-doctor/spaced-tmp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeRepo, git, REAL_REPO, SLUG } from './fixtures/course-status/make-repo.mjs';
import { REMOTE_NOTE } from './course-lock.mjs';

const SKILL = path.join(REAL_REPO, '.claude', 'skills', 'carsi-course-production', 'SKILL.md');
const text = () => fs.readFileSync(SKILL, 'utf8');

/** The lines of one "## <heading>" section, up to the next "## " heading. Throws when the heading is missing or repeated. */
export function section(md, heading) {
  const lines = md.split(/\r?\n/);
  const starts = lines.flatMap((l, i) => (l.trim() === `## ${heading}` ? [i] : []));
  if (starts.length !== 1) throw new Error(`expected exactly one "## ${heading}" heading, found ${starts.length}`);
  const rest = lines.slice(starts[0] + 1);
  const end = rest.findIndex((l) => /^## /.test(l));
  return end === -1 ? rest : rest.slice(0, end);
}

const VERIFY = /pr_release_gate\.py verify/;
const ALLOWED = /never run `pr_release_gate\.py verify` on its own/;
/** Lines in the Release path section that run verify other than the one "never ... on its own" line. */
export function verifyViolations(md) {
  return section(md, 'Release path').filter((l) => VERIFY.test(l) && !ALLOWED.test(l));
}
const indexOfFirst = (lines, re) => lines.findIndex((l) => re.test(l));

test('AC-8a headings "Course build loop" and "Release path" each appear once', () => {
  assert.ok(section(text(), 'Course build loop').length > 3);
  assert.ok(section(text(), 'Release path').length > 3);
});
test('AC-8a the claim step precedes any edit or doctor step', () => {
  const lines = section(text(), 'Course build loop');
  const claim = indexOfFirst(lines, /course:lock -- claim/);
  const edit = indexOfFirst(lines, /^\d+\. Edit\b/);
  const doctor = indexOfFirst(lines, /course:doctor/);
  assert.ok(claim >= 0 && edit >= 0 && doctor >= 0, `claim ${claim}, edit ${edit}, doctor ${doctor}`);
  assert.ok(claim < edit && claim < doctor, `claim ${claim}, edit ${edit}, doctor ${doctor}`);
});
test('AC-8a the release steps appear in order: full doctor, --gate, issue, push, pr-create, --released', () => {
  const lines = section(text(), 'Release path');
  const at = [/course:doctor -- <slug>`/, /course:status -- <slug> --gate/, /pr_release_gate\.py issue/, /git push -u origin/, /pr_release_gate\.py pr-create/, /course:status -- <slug> --released/].map((re) => indexOfFirst(lines, re));
  assert.ok(at.every((i) => i >= 0), `a step is missing: ${at.join(',')}`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] > at[i - 1], `step ${i + 1} is not after step ${i}: ${at.join(',')}`);
});
test('AC-8b only the "never run verify on its own" line in Release path mentions verify', () => {
  assert.deepEqual(verifyViolations(text()), []);
  assert.ok(section(text(), 'Release path').some((l) => ALLOWED.test(l)), 'the "never ... on its own" line is missing');
});
test('AC-8b planted: one more verify line in a temp copy is caught', () => {
  const planted = text().replace('## Governance', '## Governance\n').replace(/(## Release path\r?\n)/, '$1Run `python3 pr_release_gate.py verify` first.\n');
  assert.equal(verifyViolations(planted).length, 1);
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || process.env.TEMP || '/tmp'), 'runbook-'));
  try {
    fs.writeFileSync(path.join(tmp, 'SKILL.md'), planted);
    assert.equal(verifyViolations(fs.readFileSync(path.join(tmp, 'SKILL.md'), 'utf8')).length, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('AC-8c the other-machine sentence equals REMOTE_NOTE byte for byte', () => {
  const lines = section(text(), 'Release path');
  assert.ok(lines.some((l) => l.includes(REMOTE_NOTE)), `REMOTE_NOTE ${JSON.stringify(REMOTE_NOTE)} is not in the Release path section`);
  assert.ok(section(text(), 'Release path').some((l) => /GitHub run counts only when its `headSha` equals HEAD and the branch tip on origin/.test(l)));
});

test('AC-8d the token path in the runbook is where a real course:lock claim in a linked worktree writes it', (t) => {
  const f = makeRepo({});
  t.after(f.cleanup);
  const linked = path.join(f.base, 'linked tree');
  git(f.repo, 'worktree', 'add', '-q', '-b', 'linked-branch', linked);
  const r = spawnSync(process.execPath, [path.join(f.repo, 'scripts', 'course-lock.mjs'), 'claim', SLUG, '--holder', 'me'], { cwd: linked, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const gitDir = path.resolve(linked, git(linked, 'rev-parse', '--git-dir'));
  const common = path.resolve(linked, git(linked, 'rev-parse', '--git-common-dir'));
  assert.notEqual(gitDir, common, 'the control must run in a linked worktree');
  const actual = path.join(gitDir, 'course-lock-tokens', SLUG);
  assert.ok(fs.existsSync(actual), `no token file at ${actual}`);
  const relative = path.relative(gitDir, actual).split(path.sep).join('/');
  assert.equal(relative, 'course-lock-tokens/' + SLUG);
  const documented = `<git-dir>/${relative.replace(SLUG, '<slug>')}`;
  assert.ok(text().includes(documented), `the runbook does not name ${documented}`);
  assert.ok(text().includes('`git rev-parse --git-dir`'), 'the runbook does not say what <git-dir> is');
});
