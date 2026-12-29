/**
 * Which registers have learners actually been served? Used by scripts/check-cec-approvals.mjs.
 *
 * A change to an approval is only safe when no version it disagrees with was ever live. The live
 * site cannot say that: after a rollback it reports the older register, exactly as it does when a
 * release failed. So the answer comes from the record of deployments.
 *
 * - On a pull request or a push, GitHub's record of "Deploy Production" runs is read. A run whose
 *   deploy job passed was live. A run whose deploy job failed proves nothing either way: it is
 *   named in a note, and the release itself decides.
 * - In the release job, DigitalOcean's own list of deployments is read (CEC_RELEASE_RECORD). It
 *   includes rollbacks and anything started by hand, so its answer is final.
 *
 * FAIL-CLOSED: a record that cannot be read, or does not reach back far enough, proves nothing, so
 * the change is refused.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SHA = /^[a-f0-9]{40}$/;
const DAY = 24 * 60 * 60 * 1000;
const isSha = (value) => typeof value === 'string' && SHA.test(value);

/** DigitalOcean's phases for a deployment that ended without ever serving a visitor. */
const NEVER_LIVE = new Set(['ERROR', 'CANCELED']);

export const gitIn =
  (root) =>
  (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/**
 * Every version of the register main has held, newest first, and `base`: the register this change is
 * measured against (main, or the commit before it when this checkout is main). In CI main is
 * fetched first, with its whole history but without file contents, which git reads as needed.
 */
export function registersOnMain(root, path, inCi) {
  const git = gitIn(root);
  if (inCi) {
    const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
    git(
      'fetch', '--quiet', '--no-tags', ...(shallow ? ['--unshallow', '--filter=blob:none'] : []),
      'origin', '+refs/heads/main:refs/remotes/origin/main'
    );
  }
  const tip = git('rev-parse', '--verify', 'origin/main^{commit}').trim();
  const from = tip === git('rev-parse', 'HEAD').trim() ? `${tip}^` : tip;
  const ref = git('rev-parse', '--verify', `${from}^{commit}`).trim();
  const versions = git('log', '--first-parent', '--format=%H %cI', tip, '--', path)
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [commit, at] = line.split(' ');
      return { at: Date.parse(at), registry: registerAt(root, path, commit) };
    });
  return { base: { ref: ref.slice(0, 8), registry: registerAt(root, path, ref) }, versions };
}

/** The register in one commit, fetching the commit if this checkout does not hold it. */
export function registerAt(root, path, commit) {
  const git = gitIn(root);
  try {
    git('cat-file', '-e', `${commit}^{commit}`);
  } catch {
    git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', commit);
  }
  return JSON.parse(git('show', `${commit}:${path}`));
}

/** What the release job saved from DigitalOcean: `{ live, deployments }`, or null if unreadable. */
export function readReleaseRecord(file) {
  try {
    const record = JSON.parse(readFileSync(file, 'utf8'));
    return record && typeof record === 'object' ? record : null;
  } catch {
    return null;
  }
}

/**
 * Commits that may have been live since `since`, newest first, from DigitalOcean's list. Throws when the list
 * does not reach back that far, or when a deployment that may have been live names no commit.
 */
export function servedByDigitalOcean(record, since) {
  const deployments = Array.isArray(record?.deployments) ? record.deployments : [];
  const rows = deployments.map((d) => ({ ...d, at: Date.parse(d?.createdAt) }));
  if (rows.length === 0 || rows.some((d) => !Number.isFinite(d.at))) {
    throw new Error("DigitalOcean's list of deployments could not be read");
  }
  if (!rows.some((d) => d.at < since)) {
    throw new Error("DigitalOcean's list of deployments does not go back far enough");
  }
  const served = rows.filter((d) => d.at >= since && !NEVER_LIVE.has(d.phase));
  if (served.some((d) => !isSha(d.commit))) {
    throw new Error('DigitalOcean lists a deployment without saying which commit it ran');
  }
  served.sort((a, b) => b.at - a.at);
  return { commits: [...new Set(served.map((d) => d.commit))], unsettled: [] };
}

/** The same question put to GitHub's "Deploy Production" runs. `unsettled` runs prove nothing. */
export async function servedByGitHub(since, get, token) {
  const api = 'https://api.github.com/repos/CleanExpo/CARSI/actions';
  const read = async (url) => {
    const ask = (headers) =>
      get(url, {
        headers: { accept: 'application/vnd.github+json', ...headers },
        signal: AbortSignal.timeout(15_000),
      });
    let res = await ask(token ? { authorization: `Bearer ${token}` } : {});
    // CI's token may not be allowed to list runs; the repository is public, so ask without it.
    if (token && (res.status === 401 || res.status === 403)) res = await ask({});
    if (!res.ok) throw new Error(`GitHub's record of releases answered ${res.status}`);
    return res.json();
  };
  const created = encodeURIComponent(`>=${new Date(since).toISOString()}`);
  const runs = [];
  for (let page = 1; ; page += 1) {
    const body = await read(
      `${api}/workflows/deploy-production.yml/runs?created=${created}&per_page=100&page=${page}`
    );
    if (!Array.isArray(body?.workflow_runs) || !Number.isInteger(body.total_count)) {
      throw new Error("GitHub's record of releases could not be read");
    }
    runs.push(...body.workflow_runs);
    if (runs.length >= body.total_count) break;
    // GitHub lists at most 1,000 runs for one search.
    if (body.workflow_runs.length === 0 || page === 10) {
      throw new Error("GitHub's record of releases is incomplete");
    }
  }
  const commits = new Set();
  const unsettled = new Set();
  for (const run of runs) {
    if (run.conclusion === 'skipped') continue;
    // A run started by CI names the commit it released in its title; its own head is main's newest.
    const commit = / for ([a-f0-9]{40})$/.exec(run.display_title ?? '')?.[1] ?? run.head_sha;
    if (!isSha(commit)) throw new Error('GitHub lists a release without saying which commit it ran');
    // The live smoke is a later job: it can turn a run red after the site was updated.
    const { jobs } = await read(`${api}/runs/${run.id}/jobs?filter=all&per_page=100`);
    if (!Array.isArray(jobs)) throw new Error("GitHub's record of releases could not be read");
    const deploys = jobs.filter((job) => job.name === 'Deploy to DigitalOcean');
    if (deploys.some((job) => job.conclusion === 'success')) commits.add(commit);
    else unsettled.add(commit);
  }
  return { commits: [...commits], unsettled: [...unsettled].filter((c) => !commits.has(c)) };
}

/** Deployments are looked for from a day before the register in question reached main: clocks differ. */
export const lookBackFrom = (at) => at - DAY;
