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
 * temp directory (removed by the next run). scripts/check-guard-enumeration.stopped-run.test.mjs
 * proves that by stopping this test mid-plant.
 */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, rmdirSync, existsSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
// the whole script finished and Ctrl-C would appear to do nothing. A stopped run leaves its temp
// copy in tmpdir(); the sweep below removes such copies on the next run.

/** Remove copies left by runs that were stopped before they could clean up (older than 6 hours). */
function sweepStaleScratch() {
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith('guard-enum-') || name.startsWith('guard-enum-stopped-')) continue;
    const abs = join(tmpdir(), name);
    try {
      if (abs !== SCRATCH && Date.now() - statSync(abs).mtimeMs > 6 * 3600_000) rmSync(abs, { recursive: true, force: true });
    } catch { /* best effort */ }
  }
}
sweepStaleScratch();

/**
 * Copy the live tree as the guards enumerate it (tracked plus untracked, minus ignored) into
 * REPO, make REPO a clean committed repository, and link node_modules (ignored, large).
 * Probes planted afterwards are genuinely untracked, exactly as in the live tree.
 */
function buildCopy() {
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
  buildCopy();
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

function runScript(script) {
  try {
    execSync(`npm run ${script}`, { cwd: REPO, stdio: 'pipe', env: CLEAN_ENV });
    return 0;
  } catch (e) {
    return e.status ?? 1;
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

for (const c of CASES) {
  const abs = join(REPO, c.probe);
  /** What mkdirSync created THIS run, or undefined if the directory already existed. */
  let createdRoot;
  try {
    // PRECONDITION 1: green before the probe. A guard already failing for another reason
    // would look exactly like a guard catching our plant.
    const before = runScript(c.script);
    if (before !== 0) {
      failures.push(`${c.script}: NOT GREEN before the probe (exit ${before}) — control would be vacuous`);
      continue;
    }

    // PRECONDITION 2: do not overwrite anything real.
    if (existsSync(abs)) {
      failures.push(`${c.script}: probe path ${c.probe} already exists — refusing to overwrite`);
      continue;
    }

    // Returns the FIRST directory created, or undefined when nothing needed creating. That
    // return value is the whole safety mechanism in cleanup() — do not discard it.
    createdRoot = mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, c.content, 'utf8');

    // PRECONDITION 3: the probe must actually be UNTRACKED, or this proves nothing.
    const tracked = execSync(`git ls-files -- ${JSON.stringify(c.probe)}`, { cwd: REPO, encoding: 'utf8', env: CLEAN_ENV }).trim();
    if (tracked !== '') {
      failures.push(`${c.script}: probe is TRACKED, so it says nothing about untracked files`);
      cleanup(abs, createdRoot);
      continue;
    }

    // THE ASSERTION.
    const after = runScript(c.script);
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
