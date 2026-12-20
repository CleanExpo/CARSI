#!/usr/bin/env node
/**
 * Class-level control: every repo guard must scan files that are NOT YET TRACKED by git.
 *
 * WHY THIS EXISTS. On 2026-09-07 an independent reviewer failed a release because
 * `check:iicrc-terminology` exited 1 on committed content that had exited 0 minutes earlier,
 * while the same bytes sat untracked. The guards enumerated with bare `git ls-files`, which
 * lists ONLY tracked files, so a newly written file was invisible and the guard exited 0
 * having scanned nothing. A clean result from a check that never ran is indistinguishable
 * from a clean result from a clean tree — and it is the failure mode nobody investigates,
 * because nobody audits good news.
 *
 * FIVE guards shared the defect, and it bit hardest exactly where it mattered most:
 *   - check:iicrc-compliance is the CEC fail-closed backstop, added after 22 of 25 catalogue
 *     courses rendered unapproved CEC hours. A NEW course file is untracked by definition
 *     until it is committed, so the backstop was blind to the case it exists for.
 *   - check:standards-claims exists because a false absence claim about IICRC S520 nearly
 *     published. Brand copy is drafted as a new file too.
 *   - check:au-english enforces a founder MUST ("every CARSI course is Australian-produced").
 *
 * This test closes the CLASS, not the five instances. A sixth guard that enumerates with
 * bare `git ls-files` fails HERE, at development time, rather than in a release review.
 *
 * Each case plants that guard's OWN documented blocking fixture, taken from its own
 * non-vacuity test, so a pass cannot come from a fixture the guard was never meant to catch.
 *
 * THE PROBES NEVER TOUCH THE LIVE WORKTREE (1PCT-CARSI-GUARD-PROBE-LEFT-IN-WORKTREE-20261208).
 * The first versions planted `app/__guard_probe__/page.tsx` and the other probes inside the
 * real checkout and removed them in a `finally`. A `finally` does not run when the process is
 * stopped (Ctrl-C, SIGTERM from a CI timeout, SIGKILL), so on 07/12/2026 a stopped CI mirror
 * left `app/__guard_probe__/page.tsx` in the GP-820 worktree; the next release stopped at
 * "dirty before update". Cleanup code cannot fix that, because it is the code that did not run.
 * The design change: the test copies the tree (tracked and untracked files, as the guards see
 * it) into a private temp repository and plants every probe there. A run that is stopped at
 * any point leaves the live worktree byte for byte as it was; the worst it leaves behind is a
 * temp directory in tmpdir(). scripts/check-guard-enumeration.stopped-run.test.mjs
 * proves that by stopping this test mid-plant.
 */
import { exec, execFile, execFileSync, execSync } from 'node:child_process';
import { promisify } from 'node:util';
import { cpSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, rmdirSync, existsSync, symlinkSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

/** An inherited GIT_DIR / GIT_INDEX_FILE (set inside git hooks) would aim our git calls at the live repo. */
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

const LIVE = execSync('git rev-parse --show-toplevel', { encoding: 'utf8', env: CLEAN_ENV }).trim();

const SCRATCH = mkdtempSync(join(tmpdir(), 'guard-enum-'));
/** The only tree this test writes probes into. */
const REPO = join(SCRATCH, 'repo');

/** Remove the scratch directory, and only a directory this run created with that prefix under tmpdir(). */
function removeScratch() {
  const abs = resolve(SCRATCH);
  if (!abs.startsWith(resolve(tmpdir())) || !basename(abs).startsWith('guard-enum-')) return;
  try { rmSync(abs, { recursive: true, force: true }); } catch { /* best effort */ }
}
process.on('exit', removeScratch);
// No signal handlers on purpose: this script runs synchronously, so a handler would not run until
// the whole script finished and Ctrl-C would appear to do nothing. A stopped run therefore leaves
// its own temp copy in tmpdir(), outside the repository, for the operating system's temp cleanup.
// Nothing here deletes any directory other than the one mkdtempSync returned to THIS run: a
// name-and-age sweep of tmpdir() was tried and removed, because a name prefix cannot prove the
// directory is ours.

/**
 * Copy the live tree as the guards enumerate it (tracked plus untracked, minus ignored) into
 * REPO, make REPO a clean committed repository, and link node_modules (ignored, large).
 * Probes planted afterwards are genuinely untracked, exactly as in the live tree.
 */
function buildCopy(REPO) {
  const listing = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: LIVE, env: CLEAN_ENV, maxBuffer: 256 * 1024 * 1024,
  }).toString('utf8').split('\0').filter(Boolean);
  mkdirSync(REPO, { recursive: true });
  for (const rel of listing) {
    const src = join(LIVE, rel);
    if (!existsSync(src)) continue; // tracked, but deleted in the live worktree
    const dst = join(REPO, rel);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst, { verbatimSymlinks: true });
  }
  if (existsSync(join(LIVE, 'node_modules'))) symlinkSync(join(LIVE, 'node_modules'), join(REPO, 'node_modules'), 'dir');
  const git = (...args) => execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
    '-c', 'user.name=guard-enumeration', '-c', 'user.email=guard-enumeration@invalid', ...args,
  ], { cwd: REPO, env: CLEAN_ENV, stdio: 'pipe', maxBuffer: 256 * 1024 * 1024 });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'copy of live tree for guard-enumeration probes');
}

try {
  buildCopy(REPO);
} catch (e) {
  console.error(`FAIL - could not build the temp copy of the tree: ${e.message}`);
  process.exit(2);
}

/** Guard script, a probe path INSIDE its scan scope, and content it must reject. */
const CASES = [
  {
    script: 'check:iicrc-terminology',
    probe: 'app/__guard_probe__/page.tsx',
    // from check-iicrc-terminology.test.mjs MUST_BLOCK
    content: 'export const copy = "Get IICRC certified fast with CARSI";\n',
  },
  {
    script: 'check:iicrc-compliance',
    probe: 'app/__guard_probe__/cec-claim.tsx',
    // from check-iicrc-compliance.test.mjs MUST_BLOCK
    content: 'export const copy = "This course awards 4 IICRC CECs.";\n',
  },
  {
    script: 'check:standards-claims',
    probe: 'docs/marketing/__guard_probe__.md',
    // the 2026-07-15 incident sentence itself, from check-standards-claims.test.mjs
    content: 'S520 does not mention ozone or hydroxyl.\n',
  },
  {
    script: 'check:cec-surfaces',
    probe: 'src/lib/__guard_probe__/cec-read.ts',
    // aliased destructure of the raw column, from check-cec-surfaces.test.mjs MUST_BLOCK
    content: 'export function f(course: any) { const { cecHours: raw } = course; return raw; }\n',
  },
  {
    script: 'check:iicrc-scope',
    probe: 'data/seed/assessment-drafts/__guard_probe__.json',
    // from check-iicrc-scope.test.mjs: a non-approved course naming an IICRC standard
    content: JSON.stringify({ courseSlug: '__guard_probe__', disclaimer: 'Aligned to ANSI/IICRC S500.' }) + '\n',
  },
  {
    script: 'check:au-english',
    probe: 'data/seed/assessment-drafts/__guard_probe__.json',
    // three separate AU rules at once: US spelling x2 and US voltage
    content: JSON.stringify({
      question: 'Remove the mold using 110V equipment and check the fiberglass.',
    }) + '\n',
  },
];

let passed = 0;
const failures = [];
const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

/**
 * SPEED (2026-12-20): the 6 cases used to run one after another (12 full guard scans in a row,
 * about 2 min locally and 4 to 6 min in CI). Each case now gets its OWN clone of the temp copy and
 * the cases run side by side. A private tree per case also keeps one case's probe out of another
 * guard's scan, so no guard can pass because of a probe that was not its own (au-english and
 * iicrc-scope even share a probe path). Case 0 keeps SCRATCH/repo, which the stopped-run test
 * polls for its first probe.
 */
async function treeFor(i) {
  if (i === 0) return REPO;
  const dir = join(SCRATCH, `repo-${i}`);
  await execFileAsync('git', ['clone', '-q', '--local', REPO, dir], { env: CLEAN_ENV, maxBuffer: 64 * 1024 * 1024 });
  if (existsSync(join(LIVE, 'node_modules'))) symlinkSync(join(LIVE, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

async function runScript(script, cwd) {
  try {
    await execAsync(`npm run ${script}`, { cwd, env: CLEAN_ENV, maxBuffer: 64 * 1024 * 1024 });
    return 0;
  } catch (e) {
    return e.code ?? 1;
  }
}

/**
 * Remove the probe, and ONLY what this run created.
 *
 * The first version of this matched the parent path against '__guard_probe__' and removed it
 * with a RECURSIVE delete, while the preconditions checked only the probe FILE. A release
 * reviewer reproduced the consequence on 2026-09-07: with a real file already sitting at
 * `app/__guard_probe__/keep-me.txt`, this test exited 0 — reporting success — and deleted
 * both that file and the directory. A control that destroys a developer's work to prove the
 * guards are sound is not a control, it is a defect with a green light on it.
 *
 * Two properties replace the name match, and neither depends on the path spelling:
 *   1. `createdRoot` is what mkdirSync actually created this run (undefined when the
 *      directory already existed), so a pre-existing directory is never a deletion candidate.
 *   2. Directories go via the NON-RECURSIVE rmdir, which refuses a non-empty directory.
 *      Anything we did not put there survives, including a file written concurrently
 *      between the probe and the cleanup.
 */
function cleanup(abs, createdRoot) {
  try { rmSync(abs, { force: true }); } catch { /* best effort */ }
  if (!createdRoot) return;

  const stopAt = resolve(createdRoot);
  let dir = resolve(dirname(abs));
  for (;;) {
    try {
      rmdirSync(dir);
    } catch {
      return; // non-empty, or already gone — leave it exactly as it is
    }
    if (dir === stopAt) return;
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

async function runCase(c, i) {
  let tree;
  try {
    tree = await treeFor(i);
  } catch (e) {
    failures.push(`${c.script}: could not make its private copy of the tree (${e.message})`);
    return;
  }
  const abs = join(tree, c.probe);
  /** What mkdirSync created THIS run, or undefined if the directory already existed. */
  let createdRoot;
  try {
    // PRECONDITION 1: green before the probe. A guard already failing for another reason
    // would look exactly like a guard catching our plant.
    const before = await runScript(c.script, tree);
    if (before !== 0) {
      failures.push(`${c.script}: NOT GREEN before the probe (exit ${before}) — control would be vacuous`);
      return;
    }

    // PRECONDITION 2: do not overwrite anything real.
    if (existsSync(abs)) {
      failures.push(`${c.script}: probe path ${c.probe} already exists — refusing to overwrite`);
      return;
    }

    // Returns the FIRST directory created, or undefined when nothing needed creating. That
    // return value is the whole safety mechanism in cleanup() — do not discard it.
    createdRoot = mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, c.content, 'utf8');

    // PRECONDITION 3: the probe must actually be UNTRACKED, or this proves nothing.
    const tracked = execSync(`git ls-files -- ${JSON.stringify(c.probe)}`, { cwd: tree, encoding: 'utf8', env: CLEAN_ENV }).trim();
    if (tracked !== '') {
      failures.push(`${c.script}: probe is TRACKED, so it says nothing about untracked files`);
      return;
    }

    // THE ASSERTION.
    const after = await runScript(c.script, tree);
    if (after === 0) {
      failures.push(
        `${c.script}: exited 0 with an UNTRACKED violating file at ${c.probe}. ` +
        `It enumerates tracked files only and scanned nothing. ` +
        `Fix: \`git ls-files --cached --others --exclude-standard\`.`,
      );
    } else {
      passed += 1;
    }
  } finally {
    cleanup(abs, createdRoot);
  }
}

// All cases side by side, at most one per CPU (minimum 2) unless GUARD_ENUM_CONCURRENCY says otherwise. Case 0 is taken first and plants in
// SCRATCH/repo, as before.
// GUARD_ENUM_CONCURRENCY=1 restores the old one-case-at-a-time order (the stopped-run test uses it,
// so its child reaches the first probe as fast as before).
const limit = Number(process.env.GUARD_ENUM_CONCURRENCY) || Math.max(2, availableParallelism());
const queue = CASES.map((c, i) => [c, i]);
const workers = Array.from({ length: Math.min(limit, CASES.length) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) await runCase(...next);
});
await Promise.all(workers);

// NON-VACUITY: zero cases must fail, never silently pass over everything.
if (CASES.length === 0) {
  console.error('FAIL — no cases defined; this control would pass over everything.');
  process.exit(2);
}

if (failures.length > 0) {
  console.error(`FAIL — ${failures.length} of ${CASES.length} guards are blind to untracked files:\n`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`OK — all ${passed} guards scan untracked files.`);
