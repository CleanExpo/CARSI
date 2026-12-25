// Real-history test for course-doctor (AC-4): the GP-809 course trees before and after the fixes.
// Run: node --test scripts/course-doctor.history.test.mjs
// The two commits (2803603e before, 24de9f56 after) are on no branch a CI checkout can see, so
// both course trees are vendored as a self-contained git bundle. A missing bundle is a failure.
import './fixtures/course-doctor/spaced-tmp.mjs';
import { doctorTestEnv } from './fixtures/course-doctor/storage.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const BUNDLE = path.join(HERE, 'fixtures', 'course-doctor', 'gp809-history.bundle');
const SLUG = 'wireless-environmental-monitoring-sensor-to-service';
const PROMPTS = `data/courses/${SLUG}/images.prompts.json`;

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}

/** Unbundle into a temp clone and return an overlay dir holding the course trees at the tag. */
function overlayAt(tag, work) {
  const clone = path.join(work, 'clone');
  if (!fs.existsSync(clone)) git(['clone', '-q', BUNDLE, clone], work);
  git(['checkout', '-q', '--detach', tag], clone);
  const overlay = path.join(work, `overlay-${tag}`);
  for (const d of ['data', 'public']) fs.cpSync(path.join(clone, d), path.join(overlay, d), { recursive: true });
  return overlay;
}

function runDoctor(overlay, work) {
  const r = spawnSync(process.execPath, [path.join(HERE, 'course-doctor.mjs'), SLUG, '--overlay', overlay, '--receipt-dir', path.join(work, 'receipts')], {
    cwd: REPO,
    env: doctorTestEnv(),
    encoding: 'utf8',
    timeout: 900000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

const failLines = (out) => out.split(/\r?\n/).filter((l) => /^\S.* FAIL \d/.test(l)).map((l) => l.split(' ')[0]);
const imageLines = (out) => [...out.matchAll(new RegExp(`${PROMPTS.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+) item`, 'g'))].map((m) => Number(m[1]));

test('history: the vendored bundle exists and unbundles with no prerequisite commits', () => {
  assert.ok(fs.existsSync(BUNDLE), `missing ${BUNDLE}; this test fails rather than skips`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-history-'));
  try {
    const probe = path.join(work, 'probe');
    git(['init', '-q', probe], work);
    const verify = git(['bundle', 'verify', BUNDLE], probe);
    assert.match(verify, /complete history/);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('history: doctor on GP-809 at 2803603e fails on image-prompt lines 15, 57, 78 and 92 and reports check:quiz-balance PASS', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-history-'));
  try {
    const r = runDoctor(overlayAt('before-fixes', work), work);
    assert.notEqual(r.status, 0, r.out.slice(-2000));
    assert.ok(failLines(r.out).includes('image-prompt'), r.out.slice(-2000));
    // The quiz defect named in PR #1409 is not flagged by the unchanged checker in any committed
    // tree (spec rev 5); quiz-balance detection is proven by the AC-1 planted fault.
    assert.match(r.out, /^check:quiz-balance PASS /m, r.out.slice(-2000));
    const lines = imageLines(r.out);
    for (const n of [15, 57, 78, 92]) assert.ok(lines.includes(n), `image-prompt line ${n} not named; got ${lines.join(',')}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('history: doctor on GP-809 at 24de9f56 fails only on image items without a fittingsCheck and reports check:quiz-balance PASS', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-history-'));
  try {
    const r = runDoctor(overlayAt('after-fixes', work), work);
    assert.notEqual(r.status, 0, r.out.slice(-2000));
    assert.deepEqual([...new Set(failLines(r.out))], ['image-prompt'], r.out.slice(-3000));
    assert.ok(imageLines(r.out).length > 0);
    assert.match(r.out, /^check:quiz-balance PASS /m, r.out.slice(-2000));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

// The bundle must hold exactly the trees of the two real commits. These ids were read from this
// repository with `git rev-parse <commit>:<path>` (2803603e and 24de9f56); a re-cut bundle that
// differs, even by one byte, fails here instead of quietly becoming a different fixture.
const PINNED = {
  'before-fixes': { commit: '2803603e', tree: 'f23fd64deaa4cee9e9b87fc0a531c5b4c74178e0', prompts: 'f16b4af1eaef01bcaa92bc9f308db4a9294084f5' },
  'after-fixes': { commit: '24de9f56', tree: '281a2c5b52a9db99c8893b765b6ed3d5904aa0c1', prompts: '7d1a1a7207440b5651f7366c2e8c7a6ccb4df4b6' },
};

test('history: the bundle tags hold exactly the pinned course tree and images.prompts.json ids', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-history-'));
  try {
    const clone = path.join(work, 'clone');
    git(['clone', '-q', BUNDLE, clone], work);
    for (const [tag, want] of Object.entries(PINNED)) {
      const course = `data/courses/${SLUG}`;
      assert.equal(git(['rev-parse', `${tag}:${course}`], clone).trim(), want.tree, `${tag} (from ${want.commit}): course tree id`);
      assert.equal(git(['rev-parse', `${tag}:${PROMPTS}`], clone).trim(), want.prompts, `${tag} (from ${want.commit}): images.prompts.json blob id`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
