#!/usr/bin/env node
// course-status: where one course is in the build loop, from observed state only.
// Usage: node scripts/course-status.mjs <slug> [--gate | --released]
// The only statement of behaviour is spec section 9 (.claude/done/spm/2026-12-06-course-status-preflight-runbook/spec.md).
// States: PASS, FAIL, STALE, NOT RUN, UNKNOWN. UNKNOWN beats STALE beats the recorded result. PASS is an allow-list.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from './lib/is-entry-point.mjs';
import { courseInputs, receiptPath, receiptProvenance, PER_CHECK_TIMEOUT_MS } from './course-doctor.mjs';
import { lockStateFor, REMOTE_NOTE } from './course-lock.mjs';

export const STEP_NAMES = ['Lock', 'Doctor', 'Inputs committed', 'Pushed', 'CI on HEAD', 'Draft PR'];
export const PROV_FIELDS = ['worktree', 'head_sha', 'ci_sha256', 'exclusions_sha256', 'tools_sha256', 'course_tree_hash'];
export const DEADLINE_MS = 15000;
const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const firstLine = (e) => String((e && e.message) || e).split(/\r?\n/)[0];
const short = (s) => String(s).slice(0, 7);
const minutesSince = (iso, now) => Math.max(0, Math.round((now - Date.parse(iso)) / 60000));

/** Reads a file with three outcomes: { kind: 'absent' } | { kind: 'present', text } | { kind: 'failed', error }. */
export function readEvidence(file) {
  try {
    return { kind: 'present', text: fs.readFileSync(file, 'utf8') };
  } catch (e) {
    if (e.code === 'ENOENT') return { kind: 'absent' };
    return { kind: 'failed', error: firstLine(e) };
  }
}

/** gh command from COURSE_STATUS_GH: a JSON array of argv, or a single program name. Default gh. */
export function ghCommand(env = process.env) {
  const v = env.COURSE_STATUS_GH;
  if (!v) return ['gh'];
  if (v.trim().startsWith('[')) return JSON.parse(v);
  return [v];
}

function kill(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch { /* already gone */ }
}

/** Runs one command inside the shared deadline. Resolves { ok, stdout, error }; never rejects. */
export function runBounded(argv, cwd, deadline) {
  return new Promise((resolve) => {
    const left = deadline - Date.now();
    if (left <= 0) return resolve({ ok: false, error: 'did not answer within the 15 s deadline' });
    let child;
    let out = '';
    let err = '';
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => {
      if (child) kill(child);
      finish({ ok: false, error: 'did not answer within the 15 s deadline' });
    }, left);
    try {
      child = spawn(argv[0], argv.slice(1), { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      return finish({ ok: false, error: firstLine(e) });
    }
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => finish({ ok: false, error: firstLine(e) }));
    child.on('close', (code) => (code === 0 ? finish({ ok: true, stdout: out }) : finish({ ok: false, error: `exit ${code}: ${firstLine(err) || 'no message'}` })));
  });
}

const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const step = (n, state, detail) => ({ n, name: STEP_NAMES[n - 1], state, detail });

function stepLock(repo, slug) {
  const s = lockStateFor(repo, slug);
  // An expired lock can be stolen by another builder, so only an unexpired one proves the course is mine.
  if (s.state === 'held-by-me' && s.expired) return step(1, 'STALE', `held by me but expired, so another builder may take it over; renew it: node scripts/course-lock.mjs renew ${slug} --holder <you>`);
  if (s.state === 'held-by-me') return step(1, 'PASS', 'held by me');
  if (s.state === 'held-by-other') return step(1, 'FAIL', `held by other: ${s.holder} on ${s.host}${s.expired ? ' (expired)' : ''}`);
  if (s.state === 'none') return step(1, 'NOT RUN', 'no lock claimed');
  return step(1, 'UNKNOWN', s.reason || 'lock state unreadable');
}

function stepDoctor(repo, slug, now) {
  let prov;
  let file;
  try {
    file = receiptPath(repo, slug);
    prov = receiptProvenance(repo, slug);
  } catch (e) {
    return step(2, 'UNKNOWN', firstLine(e));
  }
  const ev = readEvidence(file);
  if (ev.kind === 'absent') return step(2, 'NOT RUN', 'no doctor receipt');
  if (ev.kind === 'failed') return step(2, 'UNKNOWN', `receipt unreadable: ${ev.error}`);
  let r;
  try {
    r = JSON.parse(ev.text);
  } catch (e) {
    return step(2, 'UNKNOWN', `receipt is not valid JSON: ${firstLine(e)}`);
  }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return step(2, 'UNKNOWN', 'receipt is not valid JSON object');
  if (r.result !== 'PASS' && r.result !== 'FAIL') {
    if (r.result === 'RUNNING') {
      const mins = r.started_at ? minutesSince(r.started_at, now) : null;
      let d = `doctor started ${r.started_at || '?'} on ${r.host || '?'}, unfinished${mins === null ? '' : `, age ${mins} min`}`;
      const limit = PER_CHECK_TIMEOUT_MS * (prov.ci_checks_run || 0);
      if (r.host === os.hostname() && r.started_at && now - Date.parse(r.started_at) > limit) d += ', abandoned run';
      return step(2, 'NOT RUN', d);
    }
    return step(2, 'NOT RUN', `receipt result is ${JSON.stringify(r.result)}, not a finished run`);
  }
  const differing = PROV_FIELDS.filter((f) => r[f] === undefined || r[f] === null || r[f] !== prov[f]);
  if (differing.length) {
    return step(2, 'STALE', `receipt differs in ${differing.map((f) => (r[f] === undefined || r[f] === null ? `${f} (missing)` : f)).join(', ')}`);
  }
  return step(2, r.result, `doctor ${r.result} at ${r.ran_at || '?'} on ${r.host || '?'}`);
}

function stepInputs(repo, slug) {
  let files;
  try {
    files = courseInputs(repo, slug);
  } catch (e) {
    if (e.code === 'DELETED_COURSE_INPUT') return step(3, 'FAIL', `course-inputs dirty: ${firstLine(e)}`);
    return step(3, 'UNKNOWN', firstLine(e));
  }
  if (!files.length) return step(3, 'UNKNOWN', 'empty course input list');
  // Ask git about the course folders, not the files on disk: a committed file that was deleted is not on disk,
  // so a list built from disk never asks about it.
  const dirs = [`data/courses/${slug}`, `public/courses/${slug}`].map((d) => `:(literal)${d}`);
  const r = spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '--', ...dirs], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return step(3, 'UNKNOWN', `git status failed: ${firstLine(r.stderr)}`);
  const lines = r.stdout.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return step(3, 'PASS', `${files.length} course files committed`);
  const shown = lines.slice(0, 6).map((l) => l.slice(3));
  return step(3, 'FAIL', `course-inputs dirty: ${shown.join(', ')}${lines.length > 6 ? `, and ${lines.length - 6} more` : ''}`);
}

function stepPushed(ctx, ls) {
  const { repo, branch, head } = ctx;
  if (!branch) return step(4, 'NOT RUN', 'detached HEAD, no branch');
  if (!ls.ok) return step(4, 'UNKNOWN', `git ls-remote: ${ls.error}`);
  const line = ls.stdout.split(/\r?\n/).find((l) => l.trim());
  if (!line) return step(4, 'NOT RUN', `branch ${branch} absent on origin`);
  const tip = line.split(/\s+/)[0];
  const up = git(repo, 'rev-parse', '--abbrev-ref', '@{upstream}');
  const upstream = up.status === 0 ? up.stdout.trim() : 'none';
  if (upstream !== `origin/${branch}`) return step(4, 'FAIL', `upstream is ${upstream}, not origin/${branch}`);
  if (tip === head) return step(4, 'PASS', `origin/${branch} is at ${short(head)}`);
  const anc = git(repo, 'merge-base', '--is-ancestor', tip, head);
  if (anc.status === 0) return step(4, 'NOT RUN', 'HEAD not pushed');
  return step(4, 'FAIL', `origin tip ${short(tip)} is not HEAD and not in HEAD's history`);
}

function stepCi(ctx, s4, runsRes, prsRes, now) {
  const { head } = ctx;
  if (!runsRes.ok) return step(5, 'UNKNOWN', `gh run list: ${runsRes.error}`);
  let all;
  try {
    all = JSON.parse(runsRes.stdout);
    if (!Array.isArray(all)) throw new Error('not a JSON array');
  } catch (e) {
    return step(5, 'UNKNOWN', `gh run list returned non-JSON: ${firstLine(e)}`);
  }
  const newest = new Map();
  for (const r of all) {
    if (!r || r.headSha !== head || r.workflowName !== 'CI') continue;
    const cur = newest.get(r.event);
    const key = (x) => [Date.parse(x.createdAt) || 0, x.databaseId || 0];
    if (!cur || key(r)[0] > key(cur)[0] || (key(r)[0] === key(cur)[0] && key(r)[1] > key(cur)[1])) newest.set(r.event, r);
  }
  const kept = [...newest.values()];
  const bad = kept.filter((r) => r.status === 'completed' && r.conclusion !== 'success');
  if (bad.length) return step(5, 'FAIL', bad.map((r) => `${r.event} run ${r.databaseId} ${r.conclusion || 'no conclusion'}`).join('; '));
  const open = kept.filter((r) => r.status !== 'completed');
  if (open.length) return step(5, 'NOT RUN', open.map((r) => `in progress, run ${r.databaseId}, ${minutesSince(r.createdAt, now)} min`).join('; '));
  if (!kept.length) {
    let since = null;
    if (prsRes && prsRes.ok) {
      try {
        const pr = JSON.parse(prsRes.stdout).find((p) => p.headRefOid === head);
        if (pr) since = { mins: minutesSince(pr.createdAt, now), of: 'PR' };
      } catch { /* leave null */ }
    }
    if (!since) {
      const c = git(ctx.repo, 'log', '-1', '--format=%cI', 'HEAD');
      if (c.status === 0 && c.stdout.trim()) since = { mins: minutesSince(c.stdout.trim(), now), of: 'HEAD commit' };
    }
    const base = since ? `no CI run ${since.mins} min after ${since.of}` : 'no CI run';
    return step(5, 'NOT RUN', since && since.of === 'PR' && since.mins > 10 ? `${base}, see "gate could not start the workflow"` : base);
  }
  if (s4.state !== 'PASS') return step(5, 'NOT RUN', s4.state === 'NOT RUN' ? 'HEAD not pushed' : `step 4 is ${s4.state}, so these runs are not tied to the pushed tip`);
  return step(5, 'PASS', kept.map((r) => `${r.event} run ${r.databaseId} success`).join('; '));
}

function stepPr(ctx, prsRes) {
  if (!prsRes.ok) return step(6, 'UNKNOWN', `gh pr list: ${prsRes.error}`);
  let prs;
  try {
    prs = JSON.parse(prsRes.stdout);
    if (!Array.isArray(prs)) throw new Error('not a JSON array');
  } catch (e) {
    return step(6, 'UNKNOWN', `gh pr list returned non-JSON: ${firstLine(e)}`);
  }
  if (!prs.length) return step(6, 'NOT RUN', `no open PR for ${ctx.branch}`);
  const match = prs.find((p) => p.headRefOid === ctx.head);
  if (match) return step(6, 'PASS', `PR #${match.number} at HEAD, ${match.isDraft ? 'draft' : 'ready for review'}`);
  return step(6, 'STALE', `PR #${prs[0].number} head ${short(prs[0].headRefOid)} differs from HEAD ${short(ctx.head)}`);
}

/** Computes the header, the six steps and the info lines. Each step is evaluated inside its own try. */
export async function computeStatus(repo, slug, o = {}) {
  const now = o.now ?? Date.now();
  const deadline = now + DEADLINE_MS;
  const guard = (n, fn) => {
    try {
      return fn();
    } catch (e) {
      return step(n, 'UNKNOWN', firstLine(e));
    }
  };
  const headR = git(repo, 'rev-parse', 'HEAD');
  const head = headR.status === 0 ? headR.stdout.trim() : '';
  const br = git(repo, 'symbolic-ref', '--short', '-q', 'HEAD');
  const branch = br.status === 0 ? br.stdout.trim() : '';
  const dirty = git(repo, 'status', '--porcelain').stdout.trim() !== '';
  let wt = repo;
  try { wt = git(repo, 'rev-parse', '--show-toplevel').stdout.trim() || repo; } catch { /* keep repo */ }
  const ctx = { repo, head, branch };
  const gh = (() => { try { return ghCommand(); } catch (e) { return { error: firstLine(e) }; } })();
  const ghRun = (args) => (Array.isArray(gh) ? runBounded([...gh, ...args], repo, deadline) : Promise.resolve({ ok: false, error: `COURSE_STATUS_GH invalid: ${gh.error}` }));
  const remote = head && branch ? runBounded(['git', 'ls-remote', 'origin', `refs/heads/${branch}`], repo, deadline) : Promise.resolve({ ok: false, error: head ? 'detached HEAD' : 'no HEAD' });
  const runs = head ? ghRun(['run', 'list', '--workflow', 'ci.yml', '--commit', head, '--limit', '100', '--json', 'databaseId,workflowName,event,attempt,status,conclusion,headSha,createdAt']) : Promise.resolve({ ok: false, error: 'no HEAD' });
  const prs = branch ? ghRun(['pr', 'list', '--head', branch, '--json', 'number,isDraft,headRefOid,createdAt']) : Promise.resolve({ ok: false, error: 'detached HEAD, no branch' });
  const s1 = guard(1, () => stepLock(repo, slug));
  const s2 = guard(2, () => stepDoctor(repo, slug, now));
  const s3 = guard(3, () => stepInputs(repo, slug));
  const [lsRes, runsRes, prsRes] = await Promise.all([remote, runs, prs]);
  const s4 = guard(4, () => stepPushed(ctx, lsRes));
  const s5 = guard(5, () => stepCi(ctx, s4, runsRes, prsRes, now));
  const s6 = guard(6, () => stepPr(ctx, prsRes));
  const info = [REMOTE_NOTE];
  info.push(commitToPr(repo, slug, prsRes, ctx));
  const header = `course-status ${slug} at ${new Date(now).toISOString()} on ${os.hostname()}, worktree ${wt}, HEAD ${short(head)}${dirty ? ' dirty' : ''}`;
  return { header, steps: [s1, s2, s3, s4, s5, s6], info };
}

function commitToPr(repo, slug, prsRes, ctx) {
  const label = 'info    commit-to-draft-PR';
  if (!prsRes.ok) return `${label}: UNKNOWN (gh pr list failed)`;
  try {
    const pr = JSON.parse(prsRes.stdout).find((p) => p.headRefOid === ctx.head) || JSON.parse(prsRes.stdout)[0];
    if (!pr) return `${label}: no PR yet`;
    const log = git(repo, 'log', '--reverse', '--format=%cI', 'origin/main..HEAD', '--', `data/courses/${slug}`, `public/courses/${slug}`);
    const first = log.status === 0 ? log.stdout.split(/\r?\n/).find(Boolean) : null;
    if (!first) return `${label}: UNKNOWN (no branch commit touches the course)`;
    return `${label}: ${Math.round((Date.parse(pr.createdAt) - Date.parse(first)) / 60000)} min`;
  } catch (e) {
    return `${label}: UNKNOWN (${firstLine(e)})`;
  }
}

export const formatStep = (s) => `${s.state.padEnd(8)} ${s.n} ${s.name}: ${s.detail}`;

export async function main(argv, repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const flags = argv.filter((a) => a.startsWith('--'));
  const bad = flags.find((f) => f !== '--gate' && f !== '--released');
  if (bad || args.length !== 1 || !SLUG_RE.test(args[0]) || (flags.includes('--gate') && flags.includes('--released'))) {
    console.error('usage: course-status <slug> [--gate | --released]');
    return 2;
  }
  const slug = args[0];
  const st = await computeStatus(repo, slug);
  console.log(st.header);
  for (const s of st.steps) console.log(formatStep(s));
  for (const l of st.info) console.log(l);
  const verdict = (ns, word) => {
    const first = st.steps.find((s) => ns.includes(s.n) && s.state !== 'PASS');
    if (!first) return 0;
    console.log(`${word}: not met, step ${first.n} (${first.name}) is ${first.state}`);
    return 1;
  };
  if (flags.includes('--gate')) return verdict([1, 2, 3], 'gate');
  if (flags.includes('--released')) return verdict([4, 5, 6], 'released');
  return 0;
}

if (isEntryPoint(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => {
    console.error(`course-status: ${firstLine(e)}`);
    process.exit(2);
  });
}
