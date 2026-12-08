#!/usr/bin/env node
// Per-course cooperative single-writer lock. Node built-ins only.
// Store: <git-common-dir>/course-locks/<slug>.json (override: COURSE_LOCK_DIR).
// Exit codes: 0 ok, 1 error (never "claimed"), 2 usage, 3 refused.
//
// Identity is a random token, not the holder name: claim and steal return one, and renew and
// release must present it, so two sessions that share a name (or a worktree) cannot act for each
// other. Every change to an existing lock runs inside one per-slug mutex (a mkdir), so a check and
// the write that follows it cannot interleave with another writer. A new lock is created by
// linking a fully written temp file into place, so the lock file never exists empty.
//
// Named limit: a mutex older than 30 s is treated as abandoned and removed. Two processes that
// both judge it stale at the same instant could both enter; the mutex is held for milliseconds, so
// this needs a crash inside the critical section plus a simultaneous recovery.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isEntryPoint } from './lib/is-entry-point.mjs';

export const DEFAULT_TTL_SECONDS = 2 * 60 * 60;
export const REMOTE_NOTE = "Locks held on another machine's clone are not visible here.";
export const STALE_MS = 30000;
const MUTEX_WAIT_MS = 2000;
const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function lockDir(cwd = process.cwd()) {
  if (process.env.COURSE_LOCK_DIR) return path.resolve(process.env.COURSE_LOCK_DIR);
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd, encoding: 'utf8' }).trim();
  return path.join(path.resolve(cwd, common), 'course-locks');
}

/**
 * Where this worktree keeps the token of a lock it holds: <this worktree's git dir>/course-lock-tokens/<slug>.
 * The worktree's own git dir (git rev-parse --git-dir), not the common dir, so another worktree of the
 * same repo cannot read it. COURSE_LOCK_TOKEN_DIR (or tokenDir) overrides the directory, for tests.
 */
export function tokenFilePath(slug, cwd = process.cwd(), tokenDir = process.env.COURSE_LOCK_TOKEN_DIR) {
  if (tokenDir) return path.join(path.resolve(tokenDir), slug);
  const gitDir = execFileSync('git', ['rev-parse', '--git-dir'], { cwd, encoding: 'utf8' }).trim();
  return path.join(path.resolve(cwd, gitDir), 'course-lock-tokens', slug);
}

function writeTokenFile(slug, token, cwd) {
  const file = tokenFilePath(slug, cwd);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, token + '\n', { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch { /* not supported on this filesystem */ }
}

function readTokenFile(slug, cwd, tokenDir) {
  try {
    return fs.readFileSync(tokenFilePath(slug, cwd, tokenDir ?? process.env.COURSE_LOCK_TOKEN_DIR), 'utf8').trim() || undefined;
  } catch (e) {
    if (e.code === 'ENOENT') return undefined;
    throw e;
  }
}

function lockPath(dir, slug) {
  return path.join(dir, `${slug}.json`);
}

function checkArgs(slug, holder, needHolder) {
  if (!slug || !SLUG_RE.test(slug)) return `invalid or missing slug: ${JSON.stringify(slug)}`;
  if (needHolder && (!holder || typeof holder !== 'string' || !holder.trim())) return '--holder <id> is required';
  return null;
}

// A parse failure is reported at once with the file's age; callers decide what an old one means.
function readLock(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { missing: true };
    throw e;
  }
  try {
    const lock = JSON.parse(text);
    if (!lock || typeof lock !== 'object' || typeof lock.holder !== 'string') throw new Error('not a lock record');
    return { lock };
  } catch (e) {
    let mtime = Date.now();
    try {
      mtime = fs.statSync(file).mtimeMs;
    } catch {
      /* file vanished: treat as new */
    }
    return { error: e, file, stale: Date.now() - mtime > STALE_MS };
  }
}

function newRecord(holder, ttl, now, cwd, extra = {}) {
  return {
    holder,
    host: os.hostname(),
    worktree: path.resolve(cwd),
    claimed_at: new Date(now).toISOString(),
    expires_at: new Date(now + ttl * 1000).toISOString(),
    ...extra,
  };
}

const newToken = () => crypto.randomBytes(16).toString('hex');

function writeAtomic(file, record) {
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(record, null, 2) + '\n');
  try {
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* best effort */ }
    throw e;
  }
}

function age(lock, now) {
  const s = Math.max(0, Math.round((now - Date.parse(lock.claimed_at)) / 1000));
  if (s < 90) return `${s}s`;
  if (s < 5400) return `${Math.round(s / 60)}m`;
  return `${(s / 3600).toFixed(1)}h`;
}

const expired = (lock, now) => !(Date.parse(lock.expires_at) > now);
const R = (code, message, extra = {}) => ({ ok: code === 0, code, message, ...extra });
const fail = (e) => R(1, `lock store error: ${e.code || ''} ${e.message}`.trim());

function corruptMessage(slug, r) {
  const head = `lock file ${r.file} for ${slug} is unreadable or corrupt: ${r.error.message}`;
  return r.stale
    ? `${head}. It is older than ${STALE_MS / 1000}s, so it is not mid-write. Recover with: node scripts/course-lock.mjs steal ${slug} --holder <id>`
    : `${head}. It is newer than ${STALE_MS / 1000}s and may be mid-write; retry shortly`;
}

// The single place a lock is changed. Everything that reads an existing lock and then writes or
// removes it runs through here.
function withMutex(dir, slug, fn) {
  fs.mkdirSync(dir, { recursive: true });
  const mutex = path.join(dir, `${slug}.mutex`);
  const deadline = Date.now() + MUTEX_WAIT_MS;
  for (;;) {
    try {
      fs.mkdirSync(mutex);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let heldMs;
      try {
        heldMs = Date.now() - fs.statSync(mutex).mtimeMs;
      } catch {
        continue; // released between mkdir and stat
      }
      if (heldMs > STALE_MS) {
        try { fs.rmdirSync(mutex); } catch { /* another recoverer got it */ }
        continue;
      }
      if (Date.now() >= deadline) return R(1, `lock for ${slug} is busy: another course-lock command holds ${mutex}; retry shortly`);
      sleep(10);
    }
  }
  try {
    return fn();
  } finally {
    try { fs.rmdirSync(mutex); } catch { /* best effort */ }
  }
}

export function claim(slug, holder, o = {}) {
  const bad = checkArgs(slug, holder, true);
  if (bad) return R(2, bad);
  const { cwd = process.cwd(), ttl = DEFAULT_TTL_SECONDS, now = Date.now(), token } = o;
  try {
    const dir = o.dir ?? lockDir(cwd);
    fs.mkdirSync(dir, { recursive: true });
    const file = lockPath(dir, slug);
    const fresh = newToken();
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(newRecord(holder, ttl, now, cwd, { token: fresh }), null, 2) + '\n', { flag: 'wx' });
    try {
      fs.linkSync(tmp, file);
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      return withMutex(dir, slug, () => onExisting(file, slug, holder, { cwd, ttl, now, token }));
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* best effort */ }
    }
    return R(0, `claimed ${slug} for ${holder}; token ${fresh}`, { token: fresh });
  } catch (e) {
    return fail(e);
  }
}

function onExisting(file, slug, holder, { cwd, ttl, now, token }) {
  const r = readLock(file);
  if (r.missing) return R(1, `lock for ${slug} vanished during claim; retry`);
  if (r.error) return R(1, corruptMessage(slug, r));
  const lock = r.lock;
  const who = `${lock.holder} on ${lock.host}, held ${age(lock, now)}`;
  if (lock.holder === holder) {
    if (!token || token !== lock.token) {
      return R(3, `${slug} is already held under the name ${holder} on ${lock.host}, held ${age(lock, now)}, and no matching --token was given; another session may hold it. Refusing claim`);
    }
    writeAtomic(file, { ...lock, expires_at: new Date(now + ttl * 1000).toISOString(), host: os.hostname(), worktree: path.resolve(cwd) });
    return R(0, `renewed ${slug} for ${holder} (already held); token ${lock.token}`, { token: lock.token });
  }
  if (expired(lock, now)) {
    return R(3, `${slug} is held by ${who} and has expired. To take it over: node scripts/course-lock.mjs steal ${slug} --holder ${holder}`);
  }
  return R(3, `${slug} is held by ${who}; refusing claim by ${holder}`);
}

// Shared by renew and release: the lock must exist, name this holder and carry this token.
function ownedBy(file, slug, holder, token, verb) {
  const r = readLock(file);
  if (r.missing) return R(3, `no lock held for ${slug}`);
  if (r.error) return R(1, corruptMessage(slug, r));
  if (r.lock.holder !== holder) return R(3, `${slug} is held by ${r.lock.holder} on ${r.lock.host}, not ${holder}; not ${verb}`);
  if (!token || token !== r.lock.token) return R(3, `${slug} is held under the name ${holder}, but the token is missing or does not match; not ${verb}`);
  return { lock: r.lock };
}

export function renew(slug, holder, o = {}) {
  const bad = checkArgs(slug, holder, true);
  if (bad) return R(2, bad);
  const { cwd = process.cwd(), ttl = DEFAULT_TTL_SECONDS, now = Date.now(), token } = o;
  try {
    const dir = o.dir ?? lockDir(cwd);
    const file = lockPath(dir, slug);
    return withMutex(dir, slug, () => {
      const own = ownedBy(file, slug, holder, token, 'renewed');
      if (!own.lock) return own;
      writeAtomic(file, { ...own.lock, expires_at: new Date(now + ttl * 1000).toISOString() });
      return R(0, `renewed ${slug} for ${holder}`);
    });
  } catch (e) {
    return fail(e);
  }
}

export function release(slug, holder, o = {}) {
  const bad = checkArgs(slug, holder, true);
  if (bad) return R(2, bad);
  try {
    const dir = o.dir ?? lockDir(o.cwd);
    const file = lockPath(dir, slug);
    return withMutex(dir, slug, () => {
      const own = ownedBy(file, slug, holder, o.token, 'released');
      if (!own.lock) return own;
      fs.unlinkSync(file);
      return R(0, `released ${slug}`);
    });
  } catch (e) {
    return fail(e);
  }
}

export function steal(slug, holder, o = {}) {
  const bad = checkArgs(slug, holder, true);
  if (bad) return R(2, bad);
  const { cwd = process.cwd(), ttl = DEFAULT_TTL_SECONDS, now = Date.now() } = o;
  try {
    const dir = o.dir ?? lockDir(cwd);
    const file = lockPath(dir, slug);
    return withMutex(dir, slug, () => {
      const r = readLock(file);
      if (r.missing) return R(3, `no lock held for ${slug}; use claim`);
      let previous = 'unreadable lock file';
      if (r.error) {
        if (!r.stale) return R(3, corruptMessage(slug, r));
      } else {
        const seen = r.lock;
        if (!expired(seen, now)) return R(3, `${slug} is held by ${seen.holder} on ${seen.host}, held ${age(seen, now)}; not expired, steal refused`);
        previous = seen.holder;
      }
      const fresh = newToken();
      writeAtomic(file, newRecord(holder, ttl, now, cwd, { token: fresh, stolen_from: previous }));
      return R(0, `stole ${slug} from ${previous}; token ${fresh}`, { previous, token: fresh });
    });
  } catch (e) {
    return fail(e);
  }
}

export function status(slug, o = {}) {
  const bad = checkArgs(slug, null, false);
  if (bad) return R(2, bad);
  const { cwd = process.cwd(), now = Date.now() } = o;
  try {
    const r = readLock(lockPath(o.dir ?? lockDir(cwd), slug));
    if (r.error) return R(1, corruptMessage(slug, r));
    if (r.missing) return R(0, `${slug}: not locked\n${REMOTE_NOTE}`, { held: false });
    const l = r.lock;
    const exp = expired(l, now);
    return R(0, `${slug}: holder ${l.holder}, host ${l.host}, age ${age(l, now)}, expired ${exp ? 'yes' : 'no'}\n${REMOTE_NOTE}`, { held: true, expired: exp });
  } catch (e) {
    return fail(e);
  }
}

/**
 * The one reader of "whose lock is this". Returns { state, reason?, holder?, host?, expired? } where state is
 * exactly one of 'held-by-me' (the lock's token equals the token file in this worktree), 'held-by-other',
 * 'none' or 'unreadable' (reason says why). The token itself is never returned.
 */
export function lockStateFor(repoOrCwd, slug, o = {}) {
  const bad = checkArgs(slug, null, false);
  if (bad) return { state: 'unreadable', reason: bad };
  const { now = Date.now() } = o;
  let r;
  try {
    r = readLock(lockPath(o.dir ?? lockDir(repoOrCwd), slug));
  } catch (e) {
    return { state: 'unreadable', reason: `lock store error for ${slug}: ${e.code || ''} ${e.message}`.trim() };
  }
  if (r.missing) return { state: 'none' };
  if (r.error) return { state: 'unreadable', reason: corruptMessage(slug, r) };
  const lock = r.lock;
  const facts = { holder: lock.holder, host: lock.host, expired: expired(lock, now) };
  let mine;
  try {
    mine = readTokenFile(slug, repoOrCwd, o.tokenDir);
  } catch (e) {
    return { state: 'unreadable', reason: `token file for ${slug} could not be read: ${e.code || ''} ${e.message}`.trim(), ...facts };
  }
  return { state: mine && lock.token && mine === lock.token ? 'held-by-me' : 'held-by-other', ...facts };
}

const COMMANDS = { claim, renew, release, steal, status };

function parse(argv) {
  const [cmd, slug, ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--holder') opts.holder = rest[++i];
    else if (rest[i] === '--token') opts.token = rest[++i];
    else if (rest[i] === '--ttl-seconds') opts.ttl = Number(rest[++i]);
    else return { error: `unknown argument ${rest[i]}` };
  }
  if (opts.ttl !== undefined && !Number.isFinite(opts.ttl)) return { error: '--ttl-seconds must be a number' };
  return { cmd, slug, opts };
}

export function main(argv) {
  const p = parse(argv);
  if (p.error || !COMMANDS[p.cmd]) {
    console.error(p.error || `usage: course-lock.mjs <${Object.keys(COMMANDS).join('|')}> <slug> --holder <id> [--token <t>] [--ttl-seconds N]`);
    return 2;
  }
  const o = {};
  if (p.opts.ttl !== undefined) o.ttl = p.opts.ttl;
  if (p.opts.token !== undefined) o.token = p.opts.token;
  const cwd = process.cwd();
  // renew and release fall back to the token file this worktree wrote; an explicit --token wins.
  if ((p.cmd === 'renew' || p.cmd === 'release') && o.token === undefined && SLUG_RE.test(p.slug || '')) {
    try {
      o.token = readTokenFile(p.slug, cwd);
    } catch (e) {
      console.error(`warn: token file not read: ${e.message}`);
    }
  }
  const res = p.cmd === 'status' ? status(p.slug, o) : COMMANDS[p.cmd](p.slug, p.opts.holder, o);
  if (res.code === 0 && res.token && (p.cmd === 'claim' || p.cmd === 'steal')) {
    try {
      writeTokenFile(p.slug, res.token, cwd);
    } catch (e) {
      console.error(`warn: token file not written (${e.message}); keep the token printed below and pass --token`);
    }
  }
  if (res.code === 0 && p.cmd === 'release') {
    try {
      fs.unlinkSync(tokenFilePath(p.slug, cwd));
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(`warn: token file not removed: ${e.message}`);
    }
  }
  (res.code === 0 ? console.log : console.error)(res.message);
  return res.code;
}

// isEntryPoint compares real paths. The old idiom (path.resolve(argv[1]) === fileURLToPath(import.meta.url))
// was false when the script was reached through a symlink (/tmp -> /private/tmp on macOS), so a claim
// exited 0 having written no lock.
if (isEntryPoint(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
