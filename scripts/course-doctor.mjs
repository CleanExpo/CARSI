#!/usr/bin/env node
// course-doctor: run every course-relevant ci.yml step against a sandbox holding one course.
// Usage: node scripts/course-doctor.mjs <slug> [--holder <id>] [--only <check>]... [--overlay <dir>]
//        [--ci-yml <file>] [--exclusions <file>] [--receipt-dir <dir>]
// Exit: 0 only with no FAIL and at least one PASS; 1 on any FAIL; 2 on a usage error; 3 on an environment error
// (a package named in package.json is not installed, or a check could not load one): no content verdict was reached.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { shArg, nodeRequireOption } from './lib/shell-quote.mjs';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from './lib/is-entry-point.mjs';

export const EXIT_ENVIRONMENT = 3; // the doctor could not run checks: a tool or install is missing
export const PER_CHECK_TIMEOUT_MS = 900000; // COURSE_DOCTOR_TIMEOUT_MS overrides it per run
export const STORAGE_UNIT_UUID = '26197317-E479-4856-A823-11F9999EC1CD';

// ------------------------------------------------------------------ ci.yml

/** Minimal reader for the run steps of every job that checks out the tree. */
export function parseCiRunSteps(text) {
  const lines = text.split(/\r?\n/);
  const jobs = [];
  let inJobs = false;
  let job = null;
  let step = null;
  const flush = () => {
    if (step && job) job.steps.push(step);
    step = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^jobs:\s*$/.test(l)) {
      inJobs = true;
      continue;
    }
    if (!inJobs) continue;
    if (/^\S/.test(l) && !/^\s*#/.test(l)) {
      flush();
      inJobs = false;
      continue;
    }
    let m = l.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (m) {
      flush();
      job = { id: m[1], steps: [] };
      jobs.push(job);
      continue;
    }
    m = l.match(/^ {6}- (.*)$/);
    if (m) {
      flush();
      step = { uses: null, run: null };
      lines[i] = '        ' + m[1];
      i--;
      continue;
    }
    m = l.match(/^ {8}(uses|run):\s*(.*)$/);
    if (m && step) {
      if (m[1] === 'uses') step.uses = m[2].trim();
      else if (/^[|>][+-]?\s*$/.test(m[2])) {
        const body = [];
        let j = i + 1;
        while (j < lines.length && (/^ {9,}\S/.test(lines[j]) || lines[j].trim() === '')) {
          body.push(lines[j].trim());
          j++;
        }
        step.run = body.join(' ');
        i = j - 1;
      } else step.run = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  flush();
  const out = [];
  for (const j of jobs) {
    if (!j.steps.some((s) => s.uses && /^actions\/checkout@/.test(s.uses))) continue;
    for (const s of j.steps) {
      if (s.run == null) continue;
      const command = s.run.replace(/\\\s+/g, ' ').replace(/\s+/g, ' ').trim();
      out.push({ job: j.id, command });
    }
  }
  return out;
}

/** Reads ci.yml, the exclusions file and package.json and builds the plan. The one place that chain lives. */
export function loadPlan(repo, o = {}) {
  const exFile = o.exclusions || path.join(repo, 'scripts', 'course-doctor.exclusions.json');
  const ciFile = o.ciYml || path.join(repo, '.github', 'workflows', 'ci.yml');
  const config = JSON.parse(fs.readFileSync(exFile, 'utf8'));
  const steps = parseCiRunSteps(fs.readFileSync(ciFile, 'utf8'));
  const plan = planChecks(steps, config);
  const scripts = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).scripts;
  return { config, steps, plan, scripts, ciFile, exFile };
}

const sha256File = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** The plan facts every receipt carries: step and check counts and the hashes of the two input files. */
export function planProvenance(loaded) {
  return { ci_steps_parsed: loaded.steps.length, ci_checks_run: loaded.plan.run.length, excluded: loaded.plan.excluded.length, ci_sha256: sha256File(loaded.ciFile), exclusions_sha256: sha256File(loaded.exFile) };
}

export function checkName(command) {
  const m = command.match(/^npm run ([^ ]+)/);
  if (m) return m[1];
  return command.length > 48 ? command.slice(0, 45) + '...' : command;
}

/** Split steps into run, excluded, and report stale exclusions and overrides. */
export function planChecks(steps, config) {
  const excl = new Map(config.exclusions.map((e) => [e.command, e]));
  const overrides = new Map((config.overrides || []).map((o) => [o.script, o]));
  const seen = new Set();
  const run = [];
  const excluded = [];
  const usedOverrides = new Set();
  for (const s of steps) {
    if (seen.has(s.command)) continue;
    seen.add(s.command);
    const e = excl.get(s.command);
    if (e) {
      excluded.push({ ...s, name: checkName(s.command), class: e.class, reason: e.reason });
      continue;
    }
    const m = s.command.match(/^npm run ([^ ]+)/);
    const ov = m && overrides.get(m[1]);
    if (ov) usedOverrides.add(ov.script);
    run.push({ ...s, name: checkName(s.command), override: ov || null });
  }
  return {
    run,
    excluded,
    staleExclusions: [...excl.keys()].filter((c) => !seen.has(c)),
    staleOverrides: [...overrides.keys()].filter((k) => !usedOverrides.has(k)),
  };
}

export function statusFromExit(code) {
  return code === 0 ? 'PASS' : 'FAIL';
}

/**
 * The bare package a failed check could not load ("Cannot find package 'tsx' imported from ..."), or null.
 * Relative and absolute specifiers are code bugs in the repository, not a missing tool, so they stay a FAIL.
 */
export function missingToolIn(output) {
  const m = String(output).match(/(?:ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND)[^\n]*?Cannot find (?:package|module) '([^'\n]+)'|Cannot find (?:package|module) '([^'\n]+)'[^\n]*?imported from/);
  const name = m && (m[1] || m[2]);
  return name && !name.startsWith('.') && !name.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(name) ? name : null;
}

const EXCLUSION_CLASSES = new Set(['setup-or-checker-self-test', 'not-course-content', 'unproven', 'needs-database', 'needs-network', 'doctor-self-test']);
// How a not-course-content claim is proved: 'probe' = the read probe saw zero reads under the course folders
// (checked by a test that runs every such entry with --probe-reads); 'fault' = a planted fault the check opens.
export const PROOF_KINDS = new Set(['probe', 'fault']);
export const SELF_TEST_COMMAND = 'npm run test:course-tools';

/** Problems in the exclusions file itself; empty means usable. One owner for the class rules. */
export function validateConfig(config) {
  const problems = [];
  const list = Array.isArray(config.exclusions) ? config.exclusions : [];
  for (const e of list) {
    if (!e || typeof e.command !== 'string' || !e.command) problems.push('an exclusion has no command');
    else if (!EXCLUSION_CLASSES.has(e.class)) problems.push(`exclusion has unknown class "${e.class}": ${e.command}`);
    else if (e.class === 'doctor-self-test' && e.command !== SELF_TEST_COMMAND) problems.push(`class doctor-self-test is valid only for ${SELF_TEST_COMMAND}: ${e.command}`);
    if (e && (typeof e.reason !== 'string' || !e.reason.trim())) problems.push(`exclusion has no reason: ${e.command}`);
    if (e && Object.hasOwn(e, 'limit')) problems.push(`exclusion has a free-text "limit"; use a proof or class "unproven": ${e.command}`);
    if (e && e.class === 'not-course-content') {
      if (!PROOF_KINDS.has(e.proof)) problems.push(`not-course-content exclusion has no proof (probe or fault): ${e.command}`);
      else if (e.proof === 'fault' && !(e.plant && e.plant.path && typeof e.plant.content === 'string')) problems.push(`proof "fault" needs a plant {path, content}: ${e.command}`);
    } else if (e && e.class === 'unproven') {
      if (typeof e.limit_id !== 'string' || !e.limit_id) problems.push(`class unproven needs a limit_id: ${e.command}`);
    }
  }
  if (!list.some((e) => e && e.command === SELF_TEST_COMMAND && e.class === 'doctor-self-test')) problems.push(`exclusions must list ${SELF_TEST_COMMAND} as doctor-self-test`);
  return problems;
}

/** A full run passes only on a PASS from a ci.yml-derived check; a partial run needs any PASS. */
export function summarise(results, { partial = false } = {}) {
  const n = (s) => results.filter((r) => r.status === s).length;
  const failed = n('FAIL');
  const passed = n('PASS');
  const env = n('ENV');
  const ciPassed = results.filter((r) => r.status === 'PASS' && r.ci).length;
  // A SKIP is a check that did not run, so it never leaves a run green. A check that does not apply records N/A with its reason.
  const skipped = n('SKIP');
  return {
    result: env > 0 ? 'ENVIRONMENT' : failed === 0 && skipped === 0 && (partial ? passed >= 1 : ciPassed >= 1) ? 'PASS' : 'FAIL',
    environment: env,
    checks: results.length,
    passed,
    failed,
    skipped,
    not_applicable: n('N/A'),
    excluded: n('EXCLUDED'),
  };
}

// ------------------------------------------------------------------ course tree hash

function walk(dir, base, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, base, out);
    else if (ent.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
}

/**
 * The one list of "what is the course": every file under data/courses/<slug>/ and
 * public/courses/<slug>/ that git would track or stage (tracked, or untracked and not ignored).
 * The sandbox copy, both hashes, the changed-during-run check and the receipt all use this list,
 * so they cannot disagree. Needs a git work tree at `root`; paths are repo-relative, sorted.
 */
export function courseInputs(root, slug) {
  if (!fs.existsSync(path.join(root, '.git'))) throw new Error(`courseInputs needs a git work tree; ${root} has no .git`);
  const ls = (...a) => {
    const r = spawnSync('git', ['ls-files', ...a, '-z', '--', `data/courses/${slug}`, `public/courses/${slug}`], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`git ls-files failed in ${root}: ${r.stderr}`);
    return r.stdout.split('\0').filter(Boolean);
  };
  const tracked = new Set(ls('--cached'));
  const listed = new Set([...tracked, ...ls('--others', '--exclude-standard')]);
  // This is the one owner of "the course's inputs", so every caller (doctor run, sandbox, receipt hash, course-status)
  // inherits this rule: a committed file missing from the worktree is an error, never a smaller course.
  // Only an untracked file that vanished after listing is simply not an input. Any other stat error must not drop a file silently.
  const deleted = [];
  const isFile = (rel) => {
    const p = path.join(root, rel);
    try {
      return fs.statSync(p).isFile();
    } catch (e) {
      if (e.code === 'ENOENT') {
        if (tracked.has(rel)) deleted.push(rel);
        return false;
      }
      throw new Error(`cannot stat course input ${p}: ${e.code || ''} ${e.message}`);
    }
  };
  const files = [...listed].filter(isFile).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (deleted.length) {
    deleted.sort();
    const e = new Error(`committed course input deleted from the worktree: ${deleted.slice(0, 6).join(', ')}${deleted.length > 6 ? `, and ${deleted.length - 6} more` : ''}`);
    e.code = 'DELETED_COURSE_INPUT';
    e.deleted = deleted;
    throw e;
  }
  if (files.length === 0) {
    const e = new Error(`no course inputs for ${slug} (data/courses/${slug}, public/courses/${slug})`);
    e.code = 'NO_COURSE_INPUTS';
    throw e;
  }
  return files;
}

/** sha256 over sorted (path, sha256 of bytes) for every file in courseInputs(root, slug). */
export function courseTreeHash(root, slug) {
  const h = crypto.createHash('sha256');
  for (const f of courseInputs(root, slug)) {
    const fh = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
    h.update(`${f}\0${fh}\n`);
  }
  return h.digest('hex');
}

/** Normalised git work tree path: forward slashes, lower case on Windows. Throws when git cannot name it. */
export function worktreeId(repo) {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: repo, encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim()) throw new Error(`git could not name the work tree of ${repo}: ${(r.stderr || '').trim()}`);
  const p = r.stdout.trim().replace(/\\/g, '/');
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

/** <git-common-dir>/course-doctor/<slug>.json. Throws when git cannot name the common dir; never falls back. */
export function receiptPath(repo, slug) {
  const r = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: repo, encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim()) throw new Error(`git rev-parse --git-common-dir failed in ${repo}: ${(r.stderr || '').trim()}; refusing to guess where receipts live`);
  return path.join(path.resolve(repo, r.stdout.trim()), 'course-doctor', `${slug}.json`);
}

/**
 * Every provenance field of a receipt, recomputed from this worktree by the same chain a full run
 * uses (ci.yml, exclusions, plan, package.json scripts, expanded commands). course-status calls this
 * and compares. ci_checks_run is the number of checks, for "per-check limit times checks".
 * Throws when git cannot name the work tree or HEAD, and with code NO_COURSE_INPUTS for an empty course
 * (pass { allowNoCourse: true } to get course_tree_hash null instead).
 */
export function receiptProvenance(repo, slug, o = {}) {
  const loaded = loadPlan(repo, o);
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  if (head.status !== 0 || !head.stdout.trim()) throw new Error(`git rev-parse HEAD failed in ${repo}: ${(head.stderr || '').trim()}`);
  let courseHash = null;
  try {
    courseHash = courseTreeHash(repo, slug);
  } catch (e) {
    if (!(o.allowNoCourse && e.code === 'NO_COURSE_INPUTS')) throw e;
  }
  return {
    worktree: worktreeId(repo),
    head_sha: head.stdout.trim(),
    ...planProvenance(loaded),
    tools_sha256: toolsSha256(repo, loaded.plan.run.map((c) => expandCheck(c, slug, loaded.scripts, '', unitTestFilesFor(repo, slug)))),
    course_tree_hash: courseHash,
  };
}

/** Script files named in the commands a plan runs, plus the doctor itself. */
export function toolFiles(commands) {
  const found = new Set(['scripts/course-doctor.mjs', 'scripts/lib/shell-quote.mjs', 'scripts/lib/is-entry-point.mjs']);
  for (const c of commands) for (const m of c.matchAll(/(?:^|[\s"'=])(?:\.\/)?(scripts\/[A-Za-z0-9_.\/-]+\.mjs|src\/[A-Za-z0-9_.\/-]+\.test\.tsx?|config\/vitest\.config\.ts)/g)) found.add(m[1]);
  return [...found].sort();
}

/** sha256 over package-lock.json and every script the plan executed (name and bytes; missing is recorded as such). */
export function toolsSha256(root, commands) {
  const h = crypto.createHash('sha256');
  for (const rel of ['package-lock.json', ...toolFiles(commands)]) {
    const p = path.join(root, rel);
    const fh = fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : 'MISSING';
    h.update(`${rel}\0${fh}\n`);
  }
  return h.digest('hex');
}

// ------------------------------------------------------------------ image-prompt rule

const FITTING = /\b(?:power[\s-]?points?|powerpoints?|gpos?|sockets?|outlets?|power[\s-]?boards?|plugs?|plugged|extension leads?|power strips?)\b/i;
const NEGATOR_ANY = /\b(?:no|without|not|never|avoid|avoiding|exclude|excluding|free of)\b/i;
const STOP_START = /^(?:and\s+|or\s+)?(?:a|an|the|with|beside|next|under|on|in|near|by|at|behind|above|below|over|plus|showing|shows)\b/i;

/** Fitting words that a prompt asks for affirmatively (negated clauses do not count). */
export function findFittingMentions(prompt) {
  const hits = [];
  for (const sentence of String(prompt).split(/(?<=[.!?;])\s+|\n+/)) {
    let negated = false;
    for (const clause of sentence.split(',')) {
      const c = clause.trim();
      if (STOP_START.test(c) || c === '') negated = false;
      if (negated) continue;
      const n = c.match(NEGATOR_ANY);
      const m = (n ? c.slice(0, n.index) : c).match(FITTING);
      if (m) hits.push(m[0]);
      if (n) negated = true;
    }
  }
  return hits;
}

function fittingsCheckOk(fc) {
  return (
    fc &&
    typeof fc === 'object' &&
    typeof fc.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(fc.date) &&
    typeof fc.result === 'string' &&
    fc.result.trim() !== '' &&
    !/fail/i.test(fc.result)
  );
}

export function checkImagePromptsText(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { problems: [], error: `images.prompts.json is not valid JSON: ${e.message}` };
  }
  if (!data || !Array.isArray(data.items)) return { problems: [], error: 'images.prompts.json has no items list' };
  const lines = text.split(/\r?\n/);
  const idLines = [];
  lines.forEach((l, i) => {
    if (/^\s*"id"\s*:/.test(l)) idLines.push(i);
  });
  const promptLineAfter = (from) => {
    for (let i = from; i < lines.length; i++) if (/^\s*"prompt"\s*:/.test(lines[i])) return i + 1;
    return null;
  };
  const problems = [];
  data.items.forEach((it, idx) => {
    const line = idLines[idx] != null ? promptLineAfter(idLines[idx]) : null;
    const id = it && it.id != null ? String(it.id) : `#${idx}`;
    if (!it || typeof it.prompt !== 'string') {
      problems.push({ id, line, spelling: null, message: 'item has no prompt text' });
      return;
    }
    const hits = findFittingMentions(it.prompt);
    if (hits.length && !fittingsCheckOk(it.fittingsCheck)) {
      problems.push({
        id,
        line,
        spelling: hits[0],
        message: `prompt asks for a mains fitting ("${hits[0]}"); remove it, or zoom-check the image and add fittingsCheck {date, result}`,
      });
    }
  });
  return { problems };
}

// ------------------------------------------------------------------ environment

function psList() {
  if (process.env.COURSE_DOCTOR_PROCESS_LIST) {
    try {
      return { text: fs.readFileSync(process.env.COURSE_DOCTOR_PROCESS_LIST, 'utf8') };
    } catch (e) {
      return { error: `process list probe failed: ${e.message}` };
    }
  }
  const r =
    process.platform === 'win32'
      ? spawnSync('powershell.exe', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { $_.CommandLine }'], { encoding: 'utf8', timeout: 60000 })
      : spawnSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf8', timeout: 60000 });
  if (r.error || r.status !== 0) return { error: `process list probe failed: ${r.error ? r.error.message : `exit ${r.status}`}` };
  return { text: r.stdout };
}

/**
 * Packages named in package.json (dependencies and devDependencies) that node_modules does not hold.
 * A tool that is declared but not installed (tsx, vitest, eslint ...) is an environment fault: a check
 * that needs it cannot say anything about the course. Returns [] when package.json cannot be read, so the
 * caller's own plan-loading error is the one that is reported.
 */
export function missingPackages(repo) {
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
  } catch {
    return [];
  }
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  return names.filter((n) => !fs.existsSync(path.join(repo, 'node_modules', ...n.split('/'), 'package.json'))).sort();
}

/** The text one stale-install problem shows. */
export function stalePackagesMessage(repo, missing) {
  return `node_modules in ${repo} is stale: ${missing.length} package(s) named in package.json are not installed (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ', ...' : ''}); run npm ci in this worktree, then retry`;
}

/** Returns a list of problem strings; empty means the environment is ready. */
export function checkEnvironment(repo) {
  const problems = [];
  if (!fs.existsSync(path.join(repo, 'node_modules', '.bin'))) problems.push(`node_modules is missing or incomplete in ${repo}; run npm ci once, then retry`);
  else {
    const missing = missingPackages(repo);
    if (missing.length) problems.push(stalePackagesMessage(repo, missing));
  }
  const ps = psList();
  if (ps.error) problems.push(ps.error);
  else {
    const norm = (s) => s.replace(/\\/g, '/').toLowerCase();
    const here = norm(repo);
    for (const line of ps.text.split(/\r?\n/)) {
      if (/\bnpm(?:-cli\.js)?["']?\s+ci\b/i.test(line) && norm(line).includes(here)) problems.push(`an npm ci is running in this worktree: ${line.trim().slice(0, 160)}; wait for it to finish`);
    }
  }
  const vol = process.env.COURSE_DOCTOR_VOLUMES_DIR || '/Volumes';
  if ((process.platform === 'darwin' || process.env.COURSE_DOCTOR_VOLUMES_DIR) && fs.existsSync(vol)) {
    const cmd = process.env.COURSE_DOCTOR_DISKUTIL;
    const r = cmd ? spawnSync(process.execPath, [cmd, 'info', STORAGE_UNIT_UUID], { encoding: 'utf8' }) : spawnSync('diskutil', ['info', STORAGE_UNIT_UUID], { encoding: 'utf8' });
    if (r.error || r.status !== 0 || !/Mounted:\s*Yes/i.test(r.stdout || '')) problems.push(`Storage Unit ${STORAGE_UNIT_UUID} is not mounted; mount it before building`);
  }
  return problems;
}

// ------------------------------------------------------------------ sandbox

function listFiles(repo) {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ls-files failed: ${r.stderr}`);
  return r.stdout.split('\0').filter(Boolean);
}

// Every sandbox file is its own copy (a copy-on-write clone where the drive supports it).
// A hard link shares the file with the worktree, so a check that writes it would change the real file.
function copyOne(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (fs.existsSync(dst)) fs.unlinkSync(dst);
  fs.copyFileSync(src, dst, fs.constants.COPYFILE_FICLONE);
}

function slugDirs(root) {
  const d = path.join(root, 'data', 'courses');
  return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
}

export function makeSandboxDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'course-doctor-'));
}

/** Builds the sandbox in `dir` (made here if the caller has none). The caller owns removal. */
export function buildSandbox({ repo, slug, overlay, dir = makeSandboxDir() }) {
  const others = new Set([...slugDirs(repo), ...(overlay ? slugDirs(overlay) : [])]);
  others.delete(slug);
  const dropped = (rel) => {
    const m = rel.match(/^(?:data|public)\/courses\/([^/]+)\//);
    return !!m && others.has(m[1]);
  };
  try {
    courseInputs(repo, slug); // refuses a course with a committed file deleted from the worktree
  } catch (e) {
    if (e.code !== 'NO_COURSE_INPUTS') throw e; // an overlay-only course has nothing in the repo
  }
  for (const rel of listFiles(repo)) {
    if (dropped(rel) || rel.startsWith('node_modules/')) continue;
    const src = path.join(repo, rel);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) continue;
    copyOne(src, path.join(dir, rel));
  }
  if (overlay) {
    const files = [];
    walk(overlay, overlay, files);
    for (const rel of files) if (!dropped(rel)) copyOne(path.join(overlay, rel), path.join(dir, rel));
  }
  // The visuals baseline is a cross-course input: keep seed-course entries and the target's, drop the rest.
  const bpath = path.join(dir, 'scripts', 'course-visuals-baseline.json');
  if (fs.existsSync(bpath)) {
    const b = JSON.parse(fs.readFileSync(bpath, 'utf8'));
    b.gaps = (b.gaps || []).filter((g) => !others.has(g.slug));
    // Removing another slug's public files makes its seed lessons look like new gaps. Those are
    // not this course's business, so record them as known; the target's own gaps are never added.
    const pg = spawnSync(process.execPath, ['scripts/check-course-visuals.mjs', '--print-gaps'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (pg.status !== 0) throw new Error(`sandbox visuals gap listing failed: ${pg.stderr}`);
    for (const g of JSON.parse(pg.stdout).gaps) if (others.has(g.slug)) b.gaps.push(g);
    fs.unlinkSync(bpath);
    fs.writeFileSync(bpath, JSON.stringify(b, null, 2));
  }
  const nm = path.join(dir, 'node_modules');
  fs.symlinkSync(path.join(repo, 'node_modules'), nm, process.platform === 'win32' ? 'junction' : 'dir');
  const git = (...a) => spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', ...a], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  git('init', '-q');
  const add = git('add', '-A');
  if (add.status !== 0) throw new Error(`sandbox git add failed: ${add.stderr}`);
  const commit = git('-c', 'user.name=course-doctor', '-c', 'user.email=course-doctor@localhost', '-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '--allow-empty', '-m', 'sandbox');
  if (commit.status !== 0) throw new Error(`sandbox git commit failed: ${commit.stderr}`);
  fs.mkdirSync(path.join(dir, '.course-doctor'), { recursive: true }); // present when the repo is itself a sandbox copy
  fs.writeFileSync(path.join(dir, '.course-doctor', 'empty.d.ts'), 'export {};\n');
  fs.writeFileSync(
    path.join(dir, '.course-doctor', 'tsconfig.json'),
    JSON.stringify({
      extends: '../tsconfig.json',
      compilerOptions: { incremental: false, noEmit: true, plugins: [] },
      include: [`../data/courses/${slug}/**/*.ts`, `../data/courses/${slug}/**/*.tsx`, `../public/courses/${slug}/**/*.ts`],
      files: ['empty.d.ts'],
      exclude: ['../node_modules', '../**/*.test.ts', '../**/*.test.tsx'],
    })
  );
  return dir;
}

export function removeSandbox(dir) {
  try {
    const nm = path.join(dir, 'node_modules');
    if (fs.existsSync(nm)) fs.rmSync(nm, { recursive: false, force: true });
  } catch {
    /* junction removal best effort */
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

// ------------------------------------------------------------------ running checks

function bashPath() {
  if (process.platform !== 'win32') return 'bash';
  for (const p of ['C:/Program Files/Git/bin/bash.exe', 'C:/Program Files (x86)/Git/bin/bash.exe']) if (fs.existsSync(p)) return p;
  return 'bash';
}

/**
 * The src unit tests doctor runs for test:unit: every src/**\/*.test.ts(x) (not *.pg.test.*, which needs
 * PostgreSQL and is excluded by config/vitest.config.ts) whose text reads data/courses and names no
 * other course folder (a single-course sandbox does not have it). Derived from the worktree, sorted.
 */
export function courseTestFiles(repo) {
  const slugs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : []);
  const courses = [...new Set([...slugs(path.join(repo, 'data', 'courses')), ...slugs(path.join(repo, 'public', 'courses'))])];
  const out = [];
  const visit = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) visit(p);
      else if (/\.test\.tsx?$/.test(ent.name) && !/\.pg\.test\./.test(ent.name)) {
        const text = fs.readFileSync(p, 'utf8');
        if (/data\/courses|'data',\s*'courses'/.test(text)) out.push({ rel: path.relative(repo, p).split(path.sep).join('/'), text });
      }
    }
  };
  if (fs.existsSync(path.join(repo, 'src'))) visit(path.join(repo, 'src'));
  return out.map((t) => ({ ...t, names: courses.filter((c) => t.text.includes(c)) })).map((t) => ({ rel: t.rel, names: t.names }));
}

export function unitTestFilesFor(repo, slug) {
  return courseTestFiles(repo).filter((t) => t.names.every((n) => n === slug)).map((t) => t.rel).sort();
}

export function expandCheck(check, slug, scripts, baseline, testFiles = []) {
  let cmd = check.command;
  if (check.override) {
    if (check.override.command === '@tsc') return 'node node_modules/typescript/bin/tsc -p .course-doctor/tsconfig.json --noEmit';
    if (check.override.command === '@vitest-course') {
      if (!testFiles.length) throw new Error('no src unit test reads data/courses without naming another course; test:unit cannot be scoped');
      // The generated Prisma client is not in the sandbox; generating it needs no network or database.
      return `DATABASE_URL=postgresql://doctor:doctor@localhost:5432/doctor node node_modules/prisma/build/index.js generate && node node_modules/vitest/vitest.mjs run --config config/vitest.config.ts ${testFiles.map(shArg).join(' ')}`;
    }
    // Substituted values are quoted words: a sandbox under a folder with a space must stay one argument.
    cmd = check.override.command.replace(/\{slug\}/g, () => shArg(slug)).replace(/\{baseline\}/g, () => shArg(baseline.split(path.sep).join('/')));
  }
  const m = cmd.match(/^npm run ([^ ]+)(?: -- (.*))?$/);
  if (m && scripts[m[1]] != null) return scripts[m[1]] + (m[2] ? ' ' + m[2] : '');
  return cmd;
}

// Test hook: logs any fs access under the target course folders, for the "no self-test reads the
// course" proof. Written to a temp file and loaded with NODE_OPTIONS=--require.
const READ_HOOK = `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const watch = (process.env.DOCTOR_WATCH || '').split(';').filter(Boolean).map((p) => path.resolve(p).toLowerCase());
const log = process.env.DOCTOR_LOG;
const append = fs.appendFileSync.bind(fs);
function hit(p, fn) {
  try {
    if (Buffer.isBuffer(p)) p = p.toString();
    if (p instanceof URL) p = require('node:url').fileURLToPath(p);
    if (typeof p !== 'string') return;
    const abs = path.resolve(p).toLowerCase();
    for (const w of watch) if (abs === w || abs.startsWith(w + path.sep)) { append(log, fn + ' ' + p + '\\n'); return; }
  } catch {}
}
for (const fn of ['readFileSync', 'openSync', 'readdirSync', 'statSync', 'lstatSync', 'opendirSync', 'createReadStream', 'readFile', 'readdir', 'open', 'stat', 'lstat']) {
  const orig = fs[fn];
  if (typeof orig !== 'function') continue;
  fs[fn] = function (p, ...rest) { hit(p, fn); return orig.call(this, p, ...rest); };
}
for (const fn of ['readFile', 'readdir', 'open', 'stat', 'lstat', 'opendir']) {
  const orig = fs.promises[fn];
  if (typeof orig !== 'function') continue;
  fs.promises[fn] = function (p, ...rest) { hit(p, 'promises.' + fn); return orig.call(this, p, ...rest); };
}
`;

function makeProbe(sandbox, slug) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-probe-'));
  const hook = path.join(dir, 'hook.cjs');
  fs.writeFileSync(hook, READ_HOOK);
  const real = fs.realpathSync.native(sandbox);
  const watch = [sandbox, real].flatMap((b) => [path.join(b, 'data', 'courses', slug), path.join(b, 'public', 'courses', slug)]).join(';');
  return { log: path.join(dir, 'reads.log'), env: { NODE_OPTIONS: nodeRequireOption(hook), DOCTOR_WATCH: watch, DOCTOR_LOG: path.join(dir, 'reads.log') } };
}

const liveChildren = new Set();

/** The one way a check's whole process tree is killed: timeout and signal paths both use it. */
export function killTree(child) {
  if (!child || child.pid == null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else {
    try {
      process.kill(-child.pid, 'SIGKILL'); // the child leads its own process group (detached)
    } catch {
      try {
        child.kill('SIGKILL');
      } catch {
        /* already gone */
      }
    }
  }
  child.stdout?.destroy();
  child.stderr?.destroy();
}

function runShell(cmd, cwd, probe) {
  const win = process.platform === 'win32';
  const sep = win ? ';' : ':';
  const pre = [path.join(cwd, 'node_modules', '.bin'), win ? 'C:/Program Files/Git/usr/bin' : ''].filter(Boolean).join(sep);
  const t0 = Date.now();
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(bashPath(), ['-c', cmd], {
      cwd,
      detached: process.platform !== 'win32',
      env: { ...process.env, PATH: `${pre}${sep}${process.env.PATH}`, NPM_CONFIG_OFFLINE: 'true', CI: 'true', COURSE_DOCTOR_ACTIVE: '1', ...(probe ? probe.env : {}) },
    });
    const limit = Number(process.env.COURSE_DOCTOR_TIMEOUT_MS) || PER_CHECK_TIMEOUT_MS;
    let finished = false;
    liveChildren.add(child);
    const timer = setTimeout(() => {
      // Kill the whole tree and report at once: a surviving grandchild would hold the pipes open.
      killTree(child);
      done(null, `\nkilled after ${(limit / 1000).toFixed(0)}s timeout`);
    }, limit);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const done = (code, extra = '') => {
      if (finished) return;
      finished = true;
      liveChildren.delete(child);
      clearTimeout(timer);
      resolve({ code, out: out + extra, secs: (Date.now() - t0) / 1000 });
    };
    child.on('error', (e) => done(null, `\n${e.message}`));
    child.on('close', (code) => done(code));
  });
}

function tail(text, n) {
  const l = text.split(/\r?\n/).filter((x) => x.trim() !== '');
  return l.slice(-n).map((x) => '    ' + x).join('\n');
}

function parseArgs(argv) {
  const o = { only: [], slug: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    if (a === '--holder') o.holder = val();
    else if (a === '--token') o.token = val();
    else if (a === '--lock-script') o.lockScript = val();
    else if (a === '--only') o.only.push(val());
    else if (a === '--overlay') o.overlay = val();
    else if (a === '--ci-yml') o.ciYml = val();
    else if (a === '--exclusions') o.exclusions = val();
    else if (a === '--receipt-dir') o.receiptDir = val();
    else if (a === '--force-run') (o.forceRun ||= []).push(val());
    else if (a === '--probe-reads') o.probeReads = true;
    else if (a.startsWith('--')) return { error: `unknown option ${a}` };
    else if (!o.slug) o.slug = a;
    else return { error: `unexpected argument ${a}` };
  }
  if (!o.slug || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(o.slug)) return { error: 'usage: course-doctor.mjs <slug> [--holder <id>]' };
  return o;
}

export async function runCli(argv, repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const o = parseArgs(argv);
  if (o.error) {
    console.error(`course-doctor: ${o.error}`);
    return 2;
  }
  if (process.env.COURSE_DOCTOR_ACTIVE) {
    console.log('recursion FAIL 0.0s');
    console.log('    course-doctor was started from inside a course-doctor run; refusing to nest');
    return 1;
  }
  const slug = o.slug;
  const overlay = o.overlay ? path.resolve(o.overlay) : null;
  if (!fs.existsSync(path.join(repo, 'data', 'courses', slug)) && !(overlay && fs.existsSync(path.join(overlay, 'data', 'courses', slug)))) {
    console.error(`course-doctor: no course folder data/courses/${slug}; check the slug`);
    return 2;
  }
  const loaded = loadPlan(repo, o);
  const { config, steps, plan, scripts } = loaded;
  const results = [];
  const details = [];
  const t0 = Date.now();
  const line = (name, status, secs) => console.log(`${name} ${status} ${secs.toFixed(1)}s`);
  const record = (name, status, secs, detail, ci = false) => {
    results.push({ name, status, seconds: secs, ci });
    line(name, status, secs);
    if (detail && (status === 'FAIL' || status === 'N/A')) console.log(detail);
  };
  const want = (name) => o.only.length === 0 || o.only.includes(name);

  // D5: an --only value that names no check is a usage error, never silently dropped.
  const known = new Set(['environment', 'image-prompt', ...plan.run.map((c) => c.name), ...plan.excluded.map((c) => c.name)]);
  const unknownOnly = o.only.filter((n) => !known.has(n));
  if (unknownOnly.length) {
    console.error(`course-doctor: --only names no check: ${unknownOnly.join(', ')}`);
    return 2;
  }

  // D2: a full run records RUNNING before anything that can throw, so a crash can never leave
  // the previous PASS standing as the receipt for a run that did not finish.
  const partial = o.only.length > 0 || !!o.forceRun;
  let provenance = planProvenance(loaded);
  let receiptFile = null;
  let writeReceipt = () => {};
  if (!partial) {
    try {
      receiptFile = o.receiptDir ? path.join(path.resolve(o.receiptDir), `${slug}.json`) : receiptPath(repo, slug);
      provenance = receiptProvenance(repo, slug, { ciYml: o.ciYml, exclusions: o.exclusions, allowNoCourse: !!overlay });
    } catch (e) {
      console.error(`course-doctor: ${e.message}`);
      return e.code === 'NO_COURSE_INPUTS' ? 2 : 1;
    }
    writeReceipt = (obj) => {
      fs.mkdirSync(path.dirname(receiptFile), { recursive: true });
      const tmpFile = `${receiptFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2));
      fs.renameSync(tmpFile, receiptFile);
    };
    // D2: RUNNING is on disk before anything that can throw, so a crash cannot leave an old PASS standing.
    writeReceipt({ result: 'RUNNING', started_at: new Date().toISOString(), host: os.hostname(), worktree: provenance.worktree, head_sha: provenance.head_sha, ci_sha256: provenance.ci_sha256, exclusions_sha256: provenance.exclusions_sha256 });
  }

  const e0 = Date.now();
  if (!o.forceRun && want('environment')) {
    const probs = checkEnvironment(repo);
    record('environment', probs.length ? 'FAIL' : 'PASS', (Date.now() - e0) / 1000, probs.map((p) => `    ${p}`).join('\n'));
  }
  // A declared tool that is not installed is an environment error, never a content FAIL: stop before any
  // check runs (whether or not the environment step was asked for) and exit 3.
  if (!o.forceRun) {
    const missing = missingPackages(repo);
    if (missing.length) {
      const why = stalePackagesMessage(repo, missing);
      if (!want('environment')) console.log(`environment FAIL 0.0s\n    ${why}`);
      console.log(`course-doctor: RESULT ENVIRONMENT-ERROR checks_run=0 reason=${why}`);
      writeReceipt({ result: 'ENVIRONMENT', reason: why, ...provenance, ran_at: new Date().toISOString(), host: os.hostname() });
      return EXIT_ENVIRONMENT;
    }
  }
  const parsedMin = config.minParsedSteps ?? 0;
  const runMin = config.minRunSteps ?? 0;
  if (steps.length < parsedMin || plan.run.length < runMin) record('ci-plan', 'FAIL', 0, `    parsed ${steps.length} run steps, expected >= ${parsedMin}; plan runs ${plan.run.length}, expected >= ${runMin}; ci.yml layout or the exclusions file has drifted`);
  const cfgProblems = validateConfig(config);
  if (cfgProblems.length) record('exclusions-config', 'FAIL', 0, cfgProblems.map((p) => `    ${p}`).join('\n'));
  for (const c of plan.staleExclusions) record('stale-exclusion', 'FAIL', 0, `    exclusions file lists a command ci.yml no longer has: ${c}`);
  for (const p of plan.staleOverrides) record(`override:${p}`, 'FAIL', 0, `    exclusions file overrides ${p} but ci.yml has no such step`);

  let sandbox = null;
  const cleanup = () => {
    if (sandbox) {
      try {
        removeSandbox(sandbox);
      } catch (e) {
        console.log(`warn: sandbox not removed: ${sandbox}: ${e.message}`);
      }
      sandbox = null;
    }
  };
  let snapshotHash = null;
  const envReasons = [];
  const onSig = () => {
    for (const c of liveChildren) killTree(c);
    cleanup();
    process.exit(130);
  };
  process.on('SIGINT', onSig);
  process.on('SIGTERM', onSig);
  try {
    let runnable = plan.run.filter((c) => want(c.name));
    if (o.forceRun) {
      runnable = [];
      for (const cmd of o.forceRun) {
        const hit = plan.excluded.find((c) => c.command === cmd);
        if (hit && hit.class === 'doctor-self-test') {
          console.error(`course-doctor: --force-run refuses ${cmd}: class doctor-self-test would recurse`);
          return 2;
        }
        if (!hit) {
          console.error(`course-doctor: --force-run names a command that is not an excluded ci.yml step: ${cmd}`);
          return 2;
        }
        runnable.push({ command: hit.command, name: hit.name, override: null });
      }
    }
    const wantImage = !o.forceRun && want('image-prompt');
    if (runnable.length || wantImage) {
      if (runnable.length) {
        sandbox = makeSandboxDir(); // owned by this function's finally from here on
        try {
          buildSandbox({ repo, slug, overlay, dir: sandbox });
          snapshotHash = courseTreeHash(sandbox, slug); // the tree every check below will see
        } catch (e) {
          record('sandbox', 'FAIL', 0, `    sandbox could not be built: ${e.message}`);
          runnable = [];
        }
      }
      const baseline = sandbox ? path.join(sandbox, 'scripts', 'course-visuals-baseline.json') : '';
      const testFiles = unitTestFilesFor(repo, slug);
      if (wantImage) {
        // Reading the one file needs no sandbox; the overlay wins over the worktree copy.
        const rel0 = path.join('data', 'courses', slug, 'images.prompts.json');
        const f = sandbox ? path.join(sandbox, rel0) : overlay && fs.existsSync(path.join(overlay, rel0)) ? path.join(overlay, rel0) : path.join(repo, rel0);
        const s0 = Date.now();
        if (!fs.existsSync(f)) record('image-prompt', 'N/A', 0, `    not applicable: the course has no images.prompts.json (data/courses/${slug}/images.prompts.json)`);
        else {
          const rel = `data/courses/${slug}/images.prompts.json`;
          const r = checkImagePromptsText(fs.readFileSync(f, 'utf8'));
          const msgs = r.error ? [`    ${rel}: ${r.error}`] : r.problems.map((p) => `    ${rel}:${p.line ?? '?'} item "${p.id}": ${p.message}`);
          record('image-prompt', msgs.length ? 'FAIL' : 'PASS', (Date.now() - s0) / 1000, msgs.join('\n'));
        }
      }
      const probes = runnable.map(() => (o.probeReads ? makeProbe(sandbox, slug) : null));
      // Four at a time; results are reported in plan order.
      const settled = runnable.map(() => null);
      let next = 0;
      const worker = async () => {
        while (next < runnable.length) {
          const i = next++;
          settled[i] = await runShell(expandCheck(runnable[i], slug, scripts, baseline, testFiles), sandbox, probes[i]);
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, runnable.length) }, worker));
      runnable.forEach((c, i) => {
        let status = statusFromExit(settled[i].code);
        const tool = status === 'FAIL' ? missingToolIn(settled[i].out) : null;
        if (tool) {
          status = 'ENV';
          envReasons.push(`${c.name} could not load package '${tool}'; the install in ${repo} is missing it. Run npm ci in this worktree, then retry`);
        }
        record(c.name, status, settled[i].secs, `    command: ${c.command}\n${tail(settled[i].out, 60)}`, true);
        if (status === 'ENV') console.log(`    environment error: ${envReasons[envReasons.length - 1]}`);
      });
      runnable.forEach((c, i) => {
        if (!probes[i]) return;
        const hits = fs.existsSync(probes[i].log) ? fs.readFileSync(probes[i].log, 'utf8').split('\n').filter(Boolean) : [];
        console.log(`PROBE-RAN ${c.command}`);
        if (hits.length) console.log(`READS-TARGET ${c.command} (${hits.length}): ${hits[0]}`);
      });
    }
    for (const c of plan.excluded) {
      if (!want(c.name) || o.forceRun) continue;
      results.push({ name: c.name, status: 'EXCLUDED', seconds: 0, class: c.class });
      line(c.name, 'EXCLUDED', 0);
    }
    void details;
    // Holding the lock is part of the result: a lost, refused or unreachable renew fails the run.
    if (o.holder) {
      const l0 = Date.now();
      const script = o.lockScript || path.join(repo, 'scripts', 'course-lock.mjs');
      if (!fs.existsSync(script)) record('lock', 'FAIL', 0, `    lock script not found: ${script}`);
      else {
        const args = [script, 'renew', slug, '--holder', o.holder];
        if (o.token) args.push('--token', o.token);
        const r = spawnSync(process.execPath, args, { cwd: repo, encoding: 'utf8' });
        const msg = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || `exit ${r.status}`;
        record('lock', r.status === 0 ? 'PASS' : 'FAIL', (Date.now() - l0) / 1000, `    ${msg}`);
      }
    }
    if (!partial && provenance.course_tree_hash && courseTreeHash(repo, slug) !== provenance.course_tree_hash) {
      record('course-changed', 'FAIL', 0, `    course changed during run: data/courses/${slug} is not the tree the checks saw; the result does not describe it`);
    }
    if (!partial && snapshotHash == null) record('snapshot', 'FAIL', 0, '    no sandbox snapshot was taken, so there is no tree hash to bind a receipt to');
    const sum = summarise(results, { partial });
    const total = (Date.now() - t0) / 1000;
    if (!partial) {
      writeReceipt({ result: sum.result, per_check: results, ...provenance, course_tree_hash: snapshotHash, ran_at: new Date().toISOString(), host: os.hostname() });
    }
    console.log(`course-doctor: RESULT ${sum.result === 'ENVIRONMENT' ? 'ENVIRONMENT-ERROR' : sum.result} checks=${sum.checks} passed=${sum.passed} failed=${sum.failed} skipped=${sum.skipped} not_applicable=${sum.not_applicable} ci_steps_parsed=${provenance.ci_steps_parsed} ci_checks_run=${provenance.ci_checks_run} excluded=${provenance.excluded} ci_sha256=${provenance.ci_sha256.slice(0, 12)} exclusions_sha256=${provenance.exclusions_sha256.slice(0, 12)} total_seconds=${total.toFixed(1)}`);
    return sum.result === 'PASS' ? 0 : sum.result === 'ENVIRONMENT' ? EXIT_ENVIRONMENT : 1;
  } finally {
    cleanup();
    process.off('SIGINT', onSig);
    process.off('SIGTERM', onSig);
  }
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await runCli(process.argv.slice(2));
}
