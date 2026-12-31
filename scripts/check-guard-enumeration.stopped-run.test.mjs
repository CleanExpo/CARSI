#!/usr/bin/env node
/**
 * 1PCT-CARSI-GUARD-PROBE-LEFT-IN-WORKTREE-20261208: a stopped check-guard-enumeration run
 * must leave the live worktree exactly as it found it.
 *
 * On 07/12/2026 the CI mirror was stopped while scripts/check-guard-enumeration.test.mjs had
 * `app/__guard_probe__/page.tsx` planted in the real checkout. A `finally` block does not run
 * when a process is killed, so the file stayed, the worktree was dirty, and the next release
 * stopped at "dirty before update". A test that only runs the guard test to completion and
 * then looks for debris passes on that broken version, because a completed run cleans up. So
 * this test STOPS the guard test at the moment its first probe exists and then checks the live
 * tree. Against the old design (probes written into the checkout) the probe is still there and
 * this fails; against the temp-copy design the live tree is untouched.
 *
 * "At the moment the first probe exists" is found by polling, not by a fixed delay, so a slow
 * machine cannot kill the run before it plants anything. If no probe ever appears the test
 * fails rather than passing over nothing.
 *
 * The child gets its own TMPDIR inside a directory this test creates, so what a killed run
 * leaves behind is contained, found, and removed here.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUARD_TEST = join(REPO, 'scripts', 'check-guard-enumeration.test.mjs');

/** The first case of the guard test plants here, inside the tree it is given. */
const FIRST_PROBE_DIR = join('app', '__guard_probe__');

const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Everything in the live tree whose name says "guard probe", empty directories included. */
function probeLeftovers() {
  const out = execFileSync('find', [
    REPO,
    '(', '-name', 'node_modules', '-o', '-name', '.git', '-o', '-name', '.next', ')', '-prune',
    '-o', '-name', '__guard_probe__*', '-print',
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\n').filter(Boolean).sort();
}

function porcelain() {
  return execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: REPO, encoding: 'utf8', env: CLEAN_ENV, maxBuffer: 64 * 1024 * 1024,
  });
}

/** Run the guard test; call `stop(child)` once its first probe exists; resolve with how it ended. */
async function runAndStopAtFirstProbe(ownTmp, stop) {
  const child = spawn(process.execPath, [GUARD_TEST], {
    cwd: REPO,
    env: { ...CLEAN_ENV, TMPDIR: ownTmp, GUARD_ENUM_CONCURRENCY: '1' },
    stdio: 'ignore',
    detached: true, // own process group, so the stop reaches the npm runs it started too
  });
  const ended = new Promise((res) => child.once('exit', (code, signal) => res({ code, signal })));

  const deadline = Date.now() + 240_000;
  let planted = false;
  while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
    const inLive = existsSync(join(REPO, FIRST_PROBE_DIR));
    const inCopy = readdirSync(ownTmp).some((d) => existsSync(join(ownTmp, d, 'repo', FIRST_PROBE_DIR)));
    if (inLive || inCopy) { planted = true; break; }
    await sleep(20);
  }
  if (planted) stop(child);
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } }
  const how = await ended;
  return { planted, ...how };
}

/**
 * A program the stopped run had started can still be writing here for a moment after it is killed,
 * and a folder that gains a file while it is being emptied cannot be removed (ENOTEMPTY). rmSync's
 * own maxRetries does not help with that on Node 22, so try again here.
 */
async function removeOwnTmp(dir) {
  for (let tries = 1; ; tries++) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch (e) {
      if (e.code !== 'ENOTEMPTY' || tries === 50) throw e;
      await sleep(200);
    }
  }
}

function withOwnTmp(fn) {
  return async () => {
    const ownTmp = mkdtempSync(join(tmpdir(), 'guard-enum-stopped-'));
    const before = { leftovers: probeLeftovers(), status: porcelain() };
    try {
      await fn(ownTmp, before);
    } finally {
      assert.ok(basename(ownTmp).startsWith('guard-enum-stopped-'));
      await removeOwnTmp(ownTmp);
    }
  };
}

// SPEED (2026-12-20): the three cases are independent (each has its own TMPDIR and stops its own
// child; none writes to the live tree), so they run side by side instead of one after another.
describe('stopped guard-enumeration runs', { concurrency: true }, () => {
  for (const signal of ['SIGKILL', 'SIGINT']) {
    test(`${signal} mid-plant leaves the live worktree untouched`, { timeout: 300_000 }, withOwnTmp(async (ownTmp, before) => {
      const result = await runAndStopAtFirstProbe(ownTmp, (child) => process.kill(-child.pid, signal));
      assert.equal(result.planted, true, 'the guard test never planted a probe, so this test proved nothing');
      assert.equal(result.signal, signal);

      const after = { leftovers: probeLeftovers(), status: porcelain() };
      assert.deepEqual(after.leftovers, before.leftovers, `a ${signal} run of guard-enumeration left probe files or directories in the live worktree`);
      assert.equal(after.status, before.status, `a ${signal} run of guard-enumeration changed git status of the live worktree`);
    }));
  }

  // The guard test must delete only the temp directory it created. A cleanup keyed on a name prefix
  // and an age (tried in an earlier revision) removed look-alike files that belong to someone else.
  test('look-alike old entries in tmpdir survive a guard-enumeration run', { timeout: 300_000 }, withOwnTmp(async (ownTmp) => {
    const longAgo = new Date(Date.now() - 7 * 3600_000);
    const note = join(ownTmp, 'guard-enum-notes.txt');
    const archive = join(ownTmp, 'guard-enum-archive');
    writeFileSync(note, 'not ours\n');
    mkdirSync(archive);
    writeFileSync(join(archive, 'keep'), 'not ours\n');
    for (const p of [note, join(archive, 'keep'), archive]) utimesSync(p, longAgo, longAgo);

    const result = await runAndStopAtFirstProbe(ownTmp, (child) => process.kill(-child.pid, 'SIGKILL'));
    assert.equal(result.planted, true, 'the guard test never planted a probe, so this test proved nothing');

    assert.ok(existsSync(note), 'a guard-enumeration run deleted an unrelated file in tmpdir');
    assert.ok(existsSync(join(archive, 'keep')), 'a guard-enumeration run deleted an unrelated directory in tmpdir');
    assert.equal(readFileSync(note, 'utf8'), 'not ours\n');
    assert.equal(readFileSync(join(archive, 'keep'), 'utf8'), 'not ours\n');
  }));
});
