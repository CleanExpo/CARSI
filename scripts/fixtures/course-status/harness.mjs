// Helpers shared by the course-status test legs. Import spaced-tmp.mjs before this file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRepo, git, BRANCH, SLUG, SCRIPTS } from './make-repo.mjs';
import * as doctor from '../../course-doctor.mjs';

export { git, BRANCH, SLUG, doctor };
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const STATUS = process.env.COURSE_STATUS_UNDER_TEST ? path.resolve(process.env.COURSE_STATUS_UNDER_TEST) : path.join(SCRIPTS, 'course-status.mjs');
export const GH_STUB = path.join(HERE, 'gh-stub.mjs');

/** A fresh fixture repo with the script under test installed. Registers cleanup on the test. */
export function fixture(t, o = {}) {
  const f = makeRepo({ statusScript: STATUS, ...o });
  t.after(f.cleanup);
  f.head = () => git(f.repo, 'rev-parse', 'HEAD');
  f.stubDir = path.join(f.base, 'stub');
  fs.mkdirSync(f.stubDir);
  return f;
}

/** Write gh stub answers. table: { 'run list': {stdout, exit, sleepMs}, 'pr list': {...} } */
export function ghTable(f, table) {
  fs.writeFileSync(path.join(f.stubDir, 'gh.json'), JSON.stringify(table));
}

export function run(f, args = [SLUG], env = {}) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(f.repo, 'scripts', 'course-status.mjs'), ...args], {
    cwd: f.repo,
    encoding: 'utf8',
    env: { ...process.env, STUB_DIR: f.stubDir, COURSE_STATUS_GH: JSON.stringify([process.execPath, GH_STUB]), ...env },
  });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const steps = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^(PASS|FAIL|STALE|NOT RUN|UNKNOWN) +(\d) ([^:]+): ?(.*)$/);
    if (m) steps[Number(m[2])] = { state: m[1], name: m[3], detail: m[4], line };
  }
  return { status: r.status, out, steps, ms: Date.now() - t0, stdout: r.stdout || '', stderr: r.stderr || '' };
}

export const PROV_FIELDS = ['worktree', 'head_sha', 'ci_sha256', 'exclusions_sha256', 'tools_sha256', 'course_tree_hash'];
export const prov = (f, slug = SLUG) => doctor.receiptProvenance(f.repo, slug);

/** Write a doctor receipt at the real receipt path. `over` replaces or (value undefined) removes fields. */
export function writeReceipt(f, over = {}, slug = SLUG) {
  const obj = { result: 'PASS', host: os.hostname(), ran_at: new Date().toISOString(), ...prov(f, slug), ...over };
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  const file = doctor.receiptPath(f.repo, slug);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2));
  return file;
}

export const runRec = (f, o = {}) => ({
  databaseId: 1,
  workflowName: 'CI',
  event: 'pull_request',
  attempt: 1,
  status: 'completed',
  conclusion: 'success',
  headSha: f.head(),
  createdAt: new Date(Date.now() - 600000).toISOString(),
  ...o,
});
export const prRec = (f, o = {}) => ({ number: 7, isDraft: true, headRefOid: f.head(), createdAt: new Date(Date.now() - 900000).toISOString(), ...o });
export const gh = (f, runs, prs) => ghTable(f, { 'run list': { stdout: JSON.stringify(runs) }, 'pr list': { stdout: JSON.stringify(prs) } });
export const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
