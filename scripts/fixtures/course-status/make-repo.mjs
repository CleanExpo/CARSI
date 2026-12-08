// Builds a temp git repo that looks enough like CARSI for course-status: a bare origin, a pushed
// branch with an upstream, one course, a tiny ci.yml and exclusions file, and the real course tools
// copied in (so the receipt's tools hash is the same one a real worktree would compute).
// Used by course-status.test.mjs and course-runbook.test.mjs. Callers import spaced-tmp.mjs first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCRIPTS = path.resolve(HERE, '..', '..');
export const REAL_REPO = path.resolve(SCRIPTS, '..');
export const BRANCH = 'feat';
export const SLUG = 'zz-course';

// core.hooksPath points at nothing: these are throwaway repos, and the machine-wide pre-push release gate must not judge them.
export function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${os.devNull}`, ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr}`);
  return r.stdout.trim();
}

const COPIED = ['course-doctor.mjs', 'course-lock.mjs', path.join('lib', 'shell-quote.mjs'), path.join('lib', 'is-entry-point.mjs')];

/** Copy one tool file into a repo's scripts folder. `from` overrides the source (used for the stub). */
export function installTool(root, rel, from = path.join(SCRIPTS, rel)) {
  fs.mkdirSync(path.dirname(path.join(root, 'scripts', rel)), { recursive: true });
  fs.copyFileSync(from, path.join(root, 'scripts', rel));
}

/**
 * Returns { base, repo, bare, cleanup }. `statusScript` is the file installed as scripts/course-status.mjs.
 * With course:false there is no data/courses folder at all.
 */
export function makeRepo({ statusScript, course = true } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-'));
  const bare = path.join(base, 'origin.git');
  const repo = path.join(base, 'work tree');
  fs.mkdirSync(bare);
  git(bare, 'init', '-q', '--bare');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  for (const rel of COPIED) installTool(repo, rel);
  if (statusScript) installTool(repo, 'course-status.mjs', statusScript);
  fs.writeFileSync(path.join(repo, 'scripts', 'check-zz.mjs'), 'process.exit(0);\n');
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ scripts: { 'test:course-tools': 'true' } }));
  fs.writeFileSync(path.join(repo, 'package-lock.json'), '{}');
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\n');
  fs.mkdirSync(path.join(repo, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.github', 'workflows', 'ci.yml'), 'jobs:\n  a:\n    steps:\n      - uses: actions/checkout@x\n      - run: node scripts/check-zz.mjs\n      - run: npm run test:course-tools\n');
  const exclusions = JSON.parse(fs.readFileSync(path.join(SCRIPTS, 'course-doctor.exclusions.json'), 'utf8'));
  const self = exclusions.exclusions.find((e) => e.class === 'doctor-self-test');
  fs.writeFileSync(path.join(repo, 'scripts', 'course-doctor.exclusions.json'), JSON.stringify({ exclusions: [self], overrides: [], minParsedSteps: 0, minRunSteps: 0 }));
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  git(repo, 'remote', 'add', 'origin', bare);
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  git(repo, 'checkout', '-q', '-b', BRANCH);
  if (course) {
    fs.mkdirSync(path.join(repo, 'data', 'courses', SLUG), { recursive: true });
    fs.writeFileSync(path.join(repo, 'data', 'courses', SLUG, 'a.md'), 'lesson one\n');
    fs.writeFileSync(path.join(repo, 'data', 'courses', SLUG, 'b.md'), 'lesson two\n');
  }
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'course');
  git(repo, 'push', '-q', '-u', 'origin', BRANCH);
  return { base, repo, bare, cleanup: () => fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 }) };
}
