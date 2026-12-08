// node --test scripts/course-lock.test.mjs
// Red legs are kept alive by one mutation table (bottom of this file): each row damages a temp
// copy of course-lock.mjs and names the tests that MUST fail against it.
import './fixtures/course-doctor/spaced-tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodeRequireOption } from './lib/shell-quote.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// COURSE_LOCK_UNDER_TEST points the whole file at another copy of the module: how a test is
// watched red against a previous version before a fix.
const CLI = process.env.COURSE_LOCK_UNDER_TEST ? path.resolve(process.env.COURSE_LOCK_UNDER_TEST) : path.join(HERE, 'course-lock.mjs');
const real = await import(pathToFileURL(CLI).href);


// ---- helpers ----
function tmpDir(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'course-lock-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
const cli = (dir, args, env = {}) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, COURSE_LOCK_DIR: dir, COURSE_LOCK_TOKEN_DIR: path.join(dir, '.tokens-default'), ...env } });
const lockFile = (dir, slug) => path.join(dir, `${slug}.json`);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tokenOf = (r) => (r.stdout || r.message || '').match(/token ([0-9a-f]{32})/)?.[1];

// ---- (a) N=8 simultaneous claims ----
test('a: 8 processes claim one slug at once; exactly one wins', async (t) => {
  const work = tmpDir(t);
  const dir = path.join(work, 'locks');
  const ops = Array.from({ length: 8 }, (_, i) => ({ fn: 'claim', slug: 'race', holder: `holder-${i}`, opts: { dir, cwd: path.join(work, `wt${i}`) }, stall: { fn: 'writeFileSync', rendezvous: { n: 8, timeoutMs: 800 } } }));
  const res = await raceOps(work, ops);
  assert.ok(res.every((r) => r.fired && r.met), `the 8 claims were not all held at their first write together: ${JSON.stringify(res)}`);
  const codes = res.map((r) => r.code);
  assert.equal(codes.filter((c) => c === 0).length, 1, `winners: ${codes.filter((c) => c === 0).length}, codes ${codes}`);
  assert.equal(codes.filter((c) => c === 3).length, 7);
});

// ---- (b) two holders, same worktree and host ----
test('b: second holder in the same worktree and host is refused', (t) => {
  const dir = tmpDir(t);
  assert.equal(real.claim('gp-809', 'alpha', { dir }).code, 0);
  const second = real.claim('gp-809', 'beta', { dir });
  assert.equal(second.code, 3);
  assert.equal(readJson(lockFile(dir, 'gp-809')).holder, 'alpha');
});

// ---- (c) steal before expiry refused ----
test('c: steal before expiry is refused and the lock is untouched', (t) => {
  const dir = tmpDir(t);
  assert.equal(real.claim('gp-809', 'alpha', { dir }).code, 0);
  const before = fs.readFileSync(lockFile(dir, 'gp-809'), 'utf8');
  assert.equal(real.steal('gp-809', 'beta', { dir }).code, 3);
  assert.equal(fs.readFileSync(lockFile(dir, 'gp-809'), 'utf8'), before);
});

// ---- (d) release by the stolen-from holder refused ----
test('d: release by the stolen-from holder is refused; file still names the new holder', (t) => {
  const dir = tmpDir(t);
  const a = real.claim('gp-809', 'alpha', { dir, ttl: 0 }); // already expired
  assert.equal(real.steal('gp-809', 'beta', { dir }).code, 0);
  assert.equal(real.release('gp-809', 'alpha', { dir, token: a.token }).code, 3);
  const l = readJson(lockFile(dir, 'gp-809'));
  assert.equal(l.holder, 'beta');
  assert.equal(l.stolen_from, 'alpha');
});

// ---- the rest run against the real implementation only ----
test('idempotent re-claim by the same holder renews and says so', (t) => {
  const dir = tmpDir(t);
  const c1 = cli(dir, ['claim', 'x1', '--holder', 'alpha', '--ttl-seconds', '60']);
  assert.equal(c1.status, 0);
  const first = readJson(lockFile(dir, 'x1'));
  const r = cli(dir, ['claim', 'x1', '--holder', 'alpha', '--token', tokenOf(c1)]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /renewed/);
  const second = readJson(lockFile(dir, 'x1'));
  assert.equal(second.claimed_at, first.claimed_at);
  assert.ok(Date.parse(second.expires_at) > Date.parse(first.expires_at));
});

test('refusal names holder, host and age; expired lock prints the steal command', (t) => {
  const dir = tmpDir(t);
  const c2 = cli(dir, ['claim', 'x2', '--holder', 'alpha']);
  const live = cli(dir, ['claim', 'x2', '--holder', 'beta']);
  assert.equal(live.status, 3);
  assert.match(live.stderr, new RegExp(`alpha on ${os.hostname()}, held`));
  cli(dir, ['release', 'x2', '--holder', 'alpha', '--token', tokenOf(c2)]);
  cli(dir, ['claim', 'x2', '--holder', 'alpha', '--ttl-seconds', '0']);
  const exp = cli(dir, ['claim', 'x2', '--holder', 'beta']);
  assert.equal(exp.status, 3);
  assert.match(exp.stderr, /course-lock\.mjs steal x2 --holder beta/);
});

test('steal of an expired lock records stolen_from and names the previous holder', (t) => {
  const dir = tmpDir(t);
  cli(dir, ['claim', 'x3', '--holder', 'alpha', '--ttl-seconds', '0']);
  const r = cli(dir, ['steal', 'x3', '--holder', 'beta']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /alpha/);
  assert.equal(readJson(lockFile(dir, 'x3')).stolen_from, 'alpha');
});

test('renew: only the same holder; rewrites expires_at', (t) => {
  const dir = tmpDir(t);
  const tok = tokenOf(cli(dir, ['claim', 'x5', '--holder', 'alpha', '--ttl-seconds', '60']));
  const before = readJson(lockFile(dir, 'x5')).expires_at;
  assert.equal(cli(dir, ['renew', 'x5', '--holder', 'beta']).status, 3);
  assert.equal(readJson(lockFile(dir, 'x5')).expires_at, before);
  assert.equal(cli(dir, ['renew', 'x5', '--holder', 'alpha', '--token', tok]).status, 0);
  assert.ok(Date.parse(readJson(lockFile(dir, 'x5')).expires_at) > Date.parse(before));
});

test('normal release by the holder deletes; other holder is refused', (t) => {
  const dir = tmpDir(t);
  const tok = tokenOf(cli(dir, ['claim', 'x6', '--holder', 'alpha']));
  assert.equal(cli(dir, ['release', 'x6', '--holder', 'beta', '--token', tok]).status, 3);
  assert.ok(fs.existsSync(lockFile(dir, 'x6')));
  assert.equal(cli(dir, ['release', 'x6', '--holder', 'alpha', '--token', tok]).status, 0);
  assert.ok(!fs.existsSync(lockFile(dir, 'x6')));
});

test('status prints holder, host, age, expired flag and the fixed remote line', (t) => {
  const dir = tmpDir(t);
  const none = cli(dir, ['status', 'x7']);
  assert.equal(none.status, 0);
  assert.match(none.stdout, /not locked/);
  const tok = tokenOf(cli(dir, ['claim', 'x7', '--holder', 'alpha']));
  const s = cli(dir, ['status', 'x7']);
  assert.equal(s.status, 0);
  assert.match(s.stdout, /holder alpha/);
  assert.match(s.stdout, new RegExp(`host ${os.hostname()}`));
  assert.match(s.stdout, /age \d/);
  assert.match(s.stdout, /expired no/);
  assert.ok(s.stdout.includes("Locks held on another machine's clone are not visible here."));
  cli(dir, ['release', 'x7', '--holder', 'alpha', '--token', tok]);
  cli(dir, ['claim', 'x7', '--holder', 'alpha', '--ttl-seconds', '0']);
  assert.match(cli(dir, ['status', 'x7']).stdout, /expired yes/);
});

test('holder is required; no default; bad slug rejected', (t) => {
  const dir = tmpDir(t);
  for (const c of ['claim', 'renew', 'release', 'steal']) {
    const r = cli(dir, [c, 'x8']);
    assert.equal(r.status, 2, c);
    assert.match(r.stderr, /--holder/);
  }
  assert.equal(fs.existsSync(lockFile(dir, 'x8')), false);
  assert.equal(cli(dir, ['claim', '../evil', '--holder', 'a']).status, 2);
});

test('unwritable lock dir exits non-zero and never says claimed', (t) => {
  const work = tmpDir(t);
  const blocker = path.join(work, 'file');
  fs.writeFileSync(blocker, 'not a directory');
  const r = cli(path.join(blocker, 'locks'), ['claim', 'x9', '--holder', 'alpha']);
  assert.notEqual(r.status, 0);
  assert.doesNotMatch(r.stdout + r.stderr, /claimed/);
});

test('default store resolves under the git common dir', (t) => {
  const repo = tmpDir(t);
  spawnSync('git', ['init', '-q', repo]);
  const env = { ...process.env };
  delete env.COURSE_LOCK_DIR;
  const r = spawnSync(process.execPath, [CLI, 'claim', 'x10', '--holder', 'alpha'], { cwd: repo, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(repo, '.git', 'course-locks', 'x10.json')));
});

test('CLI reached through a symlinked folder still claims (macOS /tmp -> /private/tmp)', (t) => {
  // A copy of the module and its lib folder, run through a link to that copy. With the old
  // entry-point idiom the claim exited 0, printed nothing and wrote no lock.
  const work = tmpDir(t);
  const realScripts = path.join(work, 'real', 'scripts');
  fs.mkdirSync(realScripts, { recursive: true });
  fs.copyFileSync(CLI, path.join(realScripts, 'course-lock.mjs'));
  fs.cpSync(path.join(HERE, 'lib'), path.join(realScripts, 'lib'), { recursive: true });
  const linked = path.join(work, 'linked');
  fs.symlinkSync(path.join(work, 'real'), linked, 'junction');
  const dir = path.join(work, 'locks');
  const r = spawnSync(process.execPath, [path.join(linked, 'scripts', 'course-lock.mjs'), 'claim', 'x11', '--holder', 'alpha'], {
    encoding: 'utf8',
    env: { ...process.env, COURSE_LOCK_DIR: dir, COURSE_LOCK_TOKEN_DIR: path.join(dir, '.tokens-default') },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /claimed x11 for alpha/);
  assert.ok(fs.existsSync(lockFile(dir, 'x11')), 'no lock file written');
});

// ---------------------------------------------------------------- K3: token identity, mutex, no empty lock

test('token: claim prints one; renew and release need it; the same name without it is refused', (t) => {
  const dir = tmpDir(t);
  const c = cli(dir, ['claim', 'k1', '--holder', 'alpha']);
  assert.equal(c.status, 0);
  const tok = tokenOf(c);
  assert.match(tok || '', /^[0-9a-f]{32}$/);
  const noFile = { COURSE_LOCK_TOKEN_DIR: path.join(dir, '.tokens-none') }; // a worktree that holds no token file
  assert.equal(cli(dir, ['renew', 'k1', '--holder', 'alpha'], noFile).status, 3, 'renew without token');
  assert.equal(cli(dir, ['renew', 'k1', '--holder', 'alpha', '--token', 'f'.repeat(32)]).status, 3, 'renew wrong token');
  assert.equal(cli(dir, ['release', 'k1', '--holder', 'alpha'], noFile).status, 3, 'release without token');
  assert.equal(cli(dir, ['claim', 'k1', '--holder', 'alpha']).status, 3, 'same name second session');
  assert.ok(fs.existsSync(lockFile(dir, 'k1')));
  assert.ok(!cli(dir, ['status', 'k1']).stdout.includes(tok), 'status must not print the token');
  assert.equal(cli(dir, ['renew', 'k1', '--holder', 'alpha', '--token', tok]).status, 0);
  assert.equal(cli(dir, ['release', 'k1', '--holder', 'alpha', '--token', tok]).status, 0);
});

test('mutex: a fresh mutex makes a mutation exit 1 after the wait; a stale one is removed', (t) => {
  const dir = tmpDir(t);
  const tok = tokenOf(cli(dir, ['claim', 'k2', '--holder', 'alpha']));
  const mutex = path.join(dir, 'k2.mutex');
  fs.mkdirSync(mutex);
  const t0 = Date.now();
  const busy = cli(dir, ['renew', 'k2', '--holder', 'alpha', '--token', tok]);
  assert.equal(busy.status, 1, busy.stderr);
  assert.match(busy.stderr, /busy/);
  assert.ok(Date.now() - t0 >= 1500, 'should have waited about 2 s');
  const old = new Date(Date.now() - 60000);
  fs.utimesSync(mutex, old, old);
  assert.equal(cli(dir, ['renew', 'k2', '--holder', 'alpha', '--token', tok]).status, 0);
  assert.ok(!fs.existsSync(mutex), 'mutex must be gone after the operation');
});

test('unparseable lock: status names the file and the recovery command; steal takes an old one, refuses a new one', (t) => {
  const dir = tmpDir(t);
  fs.mkdirSync(dir, { recursive: true });
  const f = lockFile(dir, 'k3');
  fs.writeFileSync(f, '');
  const fresh = cli(dir, ['steal', 'k3', '--holder', 'beta']);
  assert.equal(fresh.status, 3, 'a new empty file may be mid-write');
  const old = new Date(Date.now() - 60000);
  fs.utimesSync(f, old, old);
  const st = cli(dir, ['status', 'k3']);
  assert.equal(st.status, 1);
  assert.ok(st.stderr.includes(f), st.stderr);
  assert.match(st.stderr, /course-lock\.mjs steal k3 --holder/);
  const s = cli(dir, ['steal', 'k3', '--holder', 'beta']);
  assert.equal(s.status, 0, s.stderr);
  assert.equal(readJson(f).holder, 'beta');
  assert.equal(readJson(f).stolen_from, 'unreadable lock file');
});

// A child that runs one operation after a shared barrier and prints its result as JSON.
// Races are held open by a HANDSHAKE, never a sleep: at the first call of op.stall.fn the child
//   - rendezvous: writes an arrival file and waits until op.stall.rendezvous.n children have arrived, or
//   - waitFor: waits until another child writes the signal file (op.signalOnRead: that child writes it the
//     first time it reads a lock file, i.e. the moment it is inside its own check),
// each bounded by a timeout so a correct mutex (which keeps the rival out) just runs out the clock.
// The result says whether the stall point was reached (fired) and whether the handshake completed (met).
function raceChild(work) {
  const src = `
import fs from 'node:fs';
import path from 'node:path';
const [, , modPath, barrier, id, opJson] = process.argv;
const m = await import(modPath);
const op = JSON.parse(opJson);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const O = { write: fs.writeFileSync.bind(fs), exists: fs.existsSync.bind(fs), readdir: fs.readdirSync.bind(fs) };
const signal = barrier + '.signal';
const stalled = barrier + '.stalled';
const arrivals = () => O.readdir(path.dirname(barrier)).filter((x) => x.startsWith(path.basename(barrier) + '.arrive.')).length;
let fired = false;
let met = null;
if (op.stall) {
  const orig = fs[op.stall.fn];
  fs[op.stall.fn] = function (...a) {
    if (!fired) {
      fired = true;
      O.write(stalled, '');
      const h = op.stall.rendezvous || op.stall.waitFor;
      const deadline = Date.now() + h.timeoutMs;
      let ok;
      if (op.stall.rendezvous) {
        O.write(barrier + '.arrive.' + id, '');
        ok = () => arrivals() >= op.stall.rendezvous.n;
      } else ok = () => O.exists(signal);
      while (!ok() && Date.now() < deadline) sleep(2);
      met = ok();
    }
    return orig.apply(this, a);
  };
}
if (op.signalOnRead) {
  const read = fs.readFileSync;
  fs.readFileSync = function (p, ...rest) {
    if (typeof p === 'string' && p.endsWith('.json') && !O.exists(signal)) O.write(signal, '');
    return read.call(this, p, ...rest);
  };
}
O.write(barrier + '.ready.' + id, '');
while (!O.exists(barrier)) sleep(1);
// startAfterStall: this child begins only once the other child is held at its stall point, so the order is fixed by handshake.
if (op.startAfterStall) {
  const end = Date.now() + 10000;
  while (!O.exists(stalled) && Date.now() < end) sleep(1);
}
const r = m[op.fn](op.slug, op.holder, op.opts);
console.log(JSON.stringify({ code: r.code, fired, met }));
`;
  const f = path.join(work, 'race-child.mjs');
  fs.writeFileSync(f, src);
  return f;
}

async function raceOps(work, ops) {
  const child = raceChild(work);
  const barrier = path.join(work, `go-${Math.random().toString(36).slice(2)}`);
  const modUrl = pathToFileURL(CLI).href;
  const runs = ops.map((op, i) => new Promise((resolve) => {
    let out = '';
    const p = spawn(process.execPath, [child, modUrl, barrier, String(i), JSON.stringify(op)], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (d) => (out += d));
    p.on('exit', () => resolve(JSON.parse(out.trim().split('\n').pop() || '{"code":-1}')));
  }));
  const deadline = Date.now() + 20000;
  while (fs.readdirSync(work).filter((x) => x.startsWith(path.basename(barrier) + '.ready.')).length < ops.length) {
    assert.ok(Date.now() < deadline, 'children did not all reach the barrier');
    await new Promise((r) => setTimeout(r, 5));
  }
  fs.writeFileSync(barrier, 'go');
  return Promise.all(runs);
}

test('e: 8 simultaneous steals of an expired lock; exactly one wins (3 rounds)', async (t) => {
  const work = tmpDir(t);
  for (let round = 0; round < 3; round++) {
    const dir = path.join(work, `locks${round}`);
    real.claim('race', 'alpha', { dir, ttl: 0 });
    const ops = Array.from({ length: 8 }, (_, i) => ({ fn: 'steal', slug: 'race', holder: `thief-${i}`, opts: { dir }, stall: { fn: 'renameSync', rendezvous: { n: 8, timeoutMs: 800 } } }));
    const res = await raceOps(work, ops);
    assert.ok(res.some((r) => r.fired), `round ${round}: no thief reached its write, so nothing was exercised`);
    const codes = res.map((r) => r.code);
    assert.equal(codes.filter((c) => c === 0).length, 1, `round ${round}: codes ${codes}`);
    assert.equal(codes.filter((c) => c === 3).length, 7, `round ${round}: codes ${codes}`);
  }
});

test('f: release stalled between check and unlink against a steal, 10 rounds; a successful steal always leaves the thief file', async (t) => {
  const work = tmpDir(t);
  for (let i = 0; i < 10; i++) {
    const dir = path.join(work, `locks${i}`);
    const a = real.claim('race', 'alpha', { dir, ttl: 0 });
    const [rel, st] = await raceOps(work, [
      { fn: 'release', slug: 'race', holder: 'alpha', opts: { dir, token: a.token }, stall: { fn: 'unlinkSync', waitFor: { timeoutMs: 1000 } } },
      { fn: 'steal', slug: 'race', holder: 'beta', opts: { dir }, signalOnRead: true, startAfterStall: true },
    ]);
    assert.equal(rel.fired, true, `round ${i}: the stall on release never fired, so the race was not exercised`);
    assert.equal(rel.code === 0 && st.code === 3, true, `round ${i}: expected release to finish first and steal to be refused, got release ${rel.code} steal ${st.code}`);
    assert.ok(!fs.existsSync(lockFile(dir, 'race')), `round ${i}: release succeeded so no lock may remain`);
  }
});

test('g: renew stalled between check and write against a steal, 10 rounds; never both succeed', async (t) => {
  const work = tmpDir(t);
  for (let i = 0; i < 10; i++) {
    const dir = path.join(work, `locks${i}`);
    const a = real.claim('race', 'alpha', { dir, ttl: 0 });
    const [ren, st] = await raceOps(work, [
      { fn: 'renew', slug: 'race', holder: 'alpha', opts: { dir, token: a.token }, stall: { fn: 'renameSync', waitFor: { timeoutMs: 1000 } } },
      { fn: 'steal', slug: 'race', holder: 'beta', opts: { dir }, signalOnRead: true, startAfterStall: true },
    ]);
    assert.equal(ren.fired, true, `round ${i}: the stall on renew never fired, so the race was not exercised`);
    assert.equal(ren.code === 0 && st.code === 3, true, `round ${i}: expected renew to finish first and steal to be refused, got renew ${ren.code} steal ${st.code}`);
    assert.equal(readJson(lockFile(dir, 'race')).holder, 'alpha', `round ${i}`);
  }
});

test('h: a claim killed right after it first creates a file never leaves a corrupt lock', (t) => {
  const dir = tmpDir(t);
  const hook = path.join(dir, 'die-after-create.cjs');
  fs.writeFileSync(hook, `'use strict';
const fs = require('node:fs');
const lockDir = process.env.COURSE_LOCK_DIR.replace(/\\\\/g, '/').toLowerCase();
const inLock = (p) => typeof p === 'string' && p.replace(/\\\\/g, '/').toLowerCase().startsWith(lockDir + '/') && !/\\.tmp$/.test(p);
// Die the instant the final lock file comes into being, before anything else can run.
for (const fn of ['openSync', 'writeFileSync']) {
  const orig = fs[fn];
  fs[fn] = function (p, ...rest) {
    const r = orig.call(this, p, ...rest);
    const flag = fn === 'openSync' ? rest[0] : (rest[1] && rest[1].flag) || 'w';
    if (inLock(p) && typeof flag === 'string' && /[wa]/.test(flag)) process.exit(9);
    return r;
  };
}
const link = fs.linkSync;
fs.linkSync = function (a, b) { const r = link.call(this, a, b); if (inLock(b)) process.exit(9); return r; };
`);
  const locks = path.join(dir, 'locks');
  const r = spawnSync(process.execPath, [CLI, 'claim', 'k4', '--holder', 'alpha'], {
    encoding: 'utf8',
    env: { ...process.env, COURSE_LOCK_DIR: locks, NODE_OPTIONS: nodeRequireOption(hook) },
  });
  assert.equal(r.status, 9, `the hook must have killed the claim: ${r.stderr}`);
  const f = lockFile(locks, 'k4');
  if (fs.existsSync(f)) assert.doesNotThrow(() => JSON.parse(fs.readFileSync(f, 'utf8')), 'the lock file exists but is not valid JSON');
  assert.equal(cli(locks, ['status', 'k4']).status, 0, 'status must read the store cleanly after the kill');
});

// ---------------------------------------------------------------- the mutation table (red legs)
// Each row damages a temp copy of course-lock.mjs and names the tests that MUST fail against it.
// A row whose mutation changes nothing fails here, so a row cannot pass by being a no-op. `control` names
// tests the mutation must NOT break: they stay ok, so a module that merely fails to load cannot pass a row.
const MUTATIONS = [
  {
    name: 'mutex bypassed',
    mustFail: ['e:', 'f:', 'g:'],
    control: ['c:', 'd:'],
    mutate: (src) => src.replace('function withMutex(dir, slug, fn) {', 'function withMutex(dir, slug, fn) {\n  fs.mkdirSync(dir, { recursive: true });\n  return fn();\n}\nfunction withMutexUnused(dir, slug, fn) {'),
  },
  {
    name: 'claim creates the final file with open(wx) then writes',
    mustFail: ['h:'],
    control: ['c:', 'd:'],
    mutate: (src) => src.replace('fs.linkSync(tmp, file);', "{ const fd = fs.openSync(file, 'wx'); fs.writeSync(fd, fs.readFileSync(tmp)); fs.closeSync(fd); }"),
  },
  {
    name: 'claim checks exists then writes, and calls a same-worktree second holder the owner',
    mustFail: ['a:', 'b:'],
    control: ['c:'],
    mutate: (src) =>
      src.replace('export function claim(', 'function claimReal(') +
      `
export function claim(slug, holder, o = {}) {
  const dir = o.dir ?? lockDir(o.cwd);
  fs.mkdirSync(dir, { recursive: true });
  const file = lockPath(dir, slug);
  const cwd = o.cwd ?? process.cwd();
  if (fs.existsSync(file)) {
    const l = JSON.parse(fs.readFileSync(file, 'utf8'));
    return l.worktree === path.resolve(cwd) && l.host === os.hostname() ? R(0, 'claimed') : R(3, 'held');
  }
  fs.writeFileSync(file, JSON.stringify(newRecord(holder, DEFAULT_TTL_SECONDS, Date.now(), cwd, { token: 'x' })));
  return R(0, 'claimed');
}
`,
  },
  {
    name: 'steal ignores expiry',
    mustFail: ['c:'],
    control: ['b:', 'd:'],
    mutate: (src) =>
      src.replace('export function steal(', 'function stealReal(') +
      `
export function steal(slug, holder, o = {}) {
  const file = lockPath(o.dir, slug);
  const l = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...l, holder, stolen_from: l.holder }));
  return R(0, 'stole');
}
`,
  },
  {
    name: 'release ignores who holds the lock',
    mustFail: ['d:'],
    control: ['b:', 'c:'],
    mutate: (src) =>
      src.replace('export function release(', 'function releaseReal(') +
      `
export function release(slug, holder, o = {}) {
  fs.unlinkSync(lockPath(o.dir, slug));
  return R(0, 'released');
}
`,
  },
  {
    name: 'token is not checked',
    mustFail: ['token:'],
    control: ['c:', 'd:'],
    mutate: (src) => src.replace('if (!token || token !== r.lock.token) return R(3,', 'if (false) return R(3,'),
  },
];

test('mutations: every row changes the module and makes its named tests fail', { skip: process.env.COURSE_LOCK_UNDER_TEST ? 'already running against a mutated module' : false }, (t) => {
  const work = tmpDir(t);
  fs.cpSync(path.join(HERE, 'lib'), path.join(work, 'lib'), { recursive: true }); // the module imports ./lib/is-entry-point.mjs
  const source = fs.readFileSync(path.join(HERE, 'course-lock.mjs'), 'utf8');
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  MUTATIONS.forEach((row, i) => {
    const mutated = row.mutate(source);
    assert.notEqual(mutated, source, `row "${row.name}" changed nothing, so it proves nothing`);
    const copy = path.join(work, `course-lock.mut${i}.mjs`);
    fs.writeFileSync(copy, mutated);
    const env = { ...process.env, COURSE_LOCK_UNDER_TEST: copy };
    delete env.NODE_TEST_CONTEXT; // otherwise the nested runner prints no report
    const pattern = `^(?:${[...row.mustFail, ...row.control].map(esc).join('|')})`;
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${pattern}`, fileURLToPath(import.meta.url)], { encoding: 'utf8', env, timeout: 300000 });
    for (const prefix of row.control) assert.match(r.stdout, new RegExp(`^ok \\d+ - ${esc(prefix)} `, 'm'), `row "${row.name}": control test ${prefix} should stay ok\n${r.stdout.slice(-1500)}`);
    for (const prefix of row.mustFail) {
      assert.match(r.stdout, new RegExp(`^not ok \\d+ - ${esc(prefix)} `, 'm'), `row "${row.name}": test ${prefix} did not fail against it\n${r.stdout.slice(-1500)}`);
    }
  });
});

// ---------------------------------------------------------------- D9: holder-side token file; D10(b): one lock-state reader

const tokenDirOf = (dir, name) => path.join(dir, `.tokens-${name}`);

test('token file: claim writes it (owner-only where supported); renew and release read it; an explicit --token wins', (t) => {
  const dir = tmpDir(t);
  const c = cli(dir, ['claim', 'd1', '--holder', 'alpha']);
  const tok = tokenOf(c);
  const file = path.join(tokenDirOf(dir, 'default'), 'd1');
  assert.equal(fs.readFileSync(file, 'utf8').trim(), tok);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o077, 0, 'token file must be owner-only');
  assert.equal(cli(dir, ['renew', 'd1', '--holder', 'alpha']).status, 0, 'renew with no --token reads the file');
  const wrong = cli(dir, ['renew', 'd1', '--holder', 'alpha', '--token', 'f'.repeat(32)]);
  assert.equal(wrong.status, 3, 'an explicit token beats the file');
  const st = cli(dir, ['status', 'd1']);
  assert.ok(!(st.stdout + st.stderr).includes(tok), 'status must never print the token');
});

test('token file: a second worktree with no file is refused; release removes the file', (t) => {
  const dir = tmpDir(t);
  const tok = tokenOf(cli(dir, ['claim', 'd2', '--holder', 'alpha']));
  const other = { COURSE_LOCK_TOKEN_DIR: tokenDirOf(dir, 'second') };
  assert.equal(cli(dir, ['renew', 'd2', '--holder', 'alpha'], other).status, 3, 'no file in the other worktree');
  assert.equal(cli(dir, ['release', 'd2', '--holder', 'alpha'], other).status, 3);
  const file = path.join(tokenDirOf(dir, 'default'), 'd2');
  assert.ok(fs.existsSync(file));
  assert.equal(cli(dir, ['release', 'd2', '--holder', 'alpha']).status, 0);
  assert.ok(!fs.existsSync(file), 'a released lock leaves no token file');
  assert.ok(!fs.existsSync(lockFile(dir, 'd2')));
  assert.ok(tok);
});

test('token file: the file lives in the worktree git dir, so a linked worktree of the same repo cannot read it', (t) => {
  const base = tmpDir(t);
  const main = path.join(base, 'main');
  const second = path.join(base, 'second');
  const g = (cwd, ...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }).status, 0, a.join(' '));
  fs.mkdirSync(main);
  g(main, 'init', '-q');
  g(main, 'commit', '-q', '--allow-empty', '-m', 'one');
  g(main, 'worktree', 'add', '-q', second);
  const env = { ...process.env };
  delete env.COURSE_LOCK_DIR;
  delete env.COURSE_LOCK_TOKEN_DIR;
  const run = (cwd, ...a) => spawnSync(process.execPath, [CLI, ...a], { cwd, encoding: 'utf8', env });
  const c = run(main, 'claim', 'd3', '--holder', 'alpha');
  assert.equal(c.status, 0, c.stderr);
  assert.equal(run(second, 'renew', 'd3', '--holder', 'alpha').status, 3, 'the second worktree shares the lock but not the token');
  assert.equal(run(main, 'renew', 'd3', '--holder', 'alpha').status, 0);
  assert.ok(fs.existsSync(path.join(main, '.git', 'course-lock-tokens', 'd3')));
});

test('lockStateFor: held-by-me, held-by-other, none and unreadable; the answer never contains the token', (t) => {
  const dir = tmpDir(t);
  const mine = tokenDirOf(dir, 'mine');
  const theirs = tokenDirOf(dir, 'theirs');
  const ask = (slug, tokenDir) => real.lockStateFor(process.cwd(), slug, { dir, tokenDir });
  assert.equal(ask('s1', mine).state, 'none');
  const tok = tokenOf(cli(dir, ['claim', 's1', '--holder', 'alpha'], { COURSE_LOCK_TOKEN_DIR: mine }));
  const me = ask('s1', mine);
  assert.equal(me.state, 'held-by-me');
  const other = ask('s1', theirs);
  assert.equal(other.state, 'held-by-other');
  assert.equal(other.holder, 'alpha');
  fs.mkdirSync(theirs, { recursive: true });
  fs.writeFileSync(path.join(theirs, 's1'), `${'0'.repeat(32)}\n`);
  assert.equal(ask('s1', theirs).state, 'held-by-other', 'a token that does not match the lock is not mine');
  fs.writeFileSync(lockFile(dir, 's2'), '{ not json');
  const bad = ask('s2', mine);
  assert.equal(bad.state, 'unreadable');
  assert.match(bad.reason, /s2/);
  for (const r of [me, other, bad, ask('s9', mine)]) assert.ok(!JSON.stringify(r).includes(tok), 'the token must not be returned');
});
