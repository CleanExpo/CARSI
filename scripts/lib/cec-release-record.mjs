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
 * the change is refused. This relies on DigitalOcean keeping its list; what to do when it does not
 * is in docs/cec-submissions/renewals-2027-01-18/README.md.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SHA = /^[a-f0-9]{40}$/;
const DAY = 24 * 60 * 60 * 1000;
const isSha = (value) => typeof value === 'string' && SHA.test(value);

/**
 * DigitalOcean's phases. Only the first two show that a build served visitors. The next two ended
 * without ever serving one. Anything else, such as DEPLOYING or a phase we do not know, may be
 * serving someone by now: what it holds is protected, and it proves nothing.
 * We take DigitalOcean's word that SUPERSEDED means "was live, then replaced". Not confirmed: whether
 * a build replaced while still waiting can be given the same name.
 */
const WAS_LIVE = new Set(['ACTIVE', 'SUPERSEDED']);
const NEVER_LIVE = new Set(['ERROR', 'CANCELED']);

/** A moment as both services write it. `Date.parse` alone reads 0 as the year 2000. */
const moment = (value) =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(value)
    ? Date.parse(value)
    : Number.NaN;

export const gitIn =
  (root) =>
  (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/**
 * Every version of the register main has held, newest first, the commit checked out, and `base`: the register this change is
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
  const head = git('rev-parse', 'HEAD').trim();
  const from = tip === head ? `${tip}^` : tip;
  const ref = git('rev-parse', '--verify', `${from}^{commit}`).trim();
  const versions = git('log', '--first-parent', '--format=%H %cI', tip, '--', path)
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [commit, at] = line.split(' ');
      // A version that is not a register, or is gone, gave nobody credit the site could read. It is
      // kept as null and named, because one bad commit must not stop every release after it.
      let registry = null;
      try {
        registry = registerAt(root, path, commit);
      } catch {
        registry = null;
      }
      return { commit, at: Date.parse(at), registry };
    });
  // When main's own register is broken, the change that mends it is measured against the newest one
  // that could be read.
  let base;
  try {
    base = { ref: ref.slice(0, 8), registry: registerAt(root, path, ref) };
  } catch (err) {
    const last = versions.find((v) => v.commit !== head && v.registry);
    if (!last) throw err;
    base = { ref: last.commit.slice(0, 8), registry: last.registry };
  }
  return { head, base, versions };
}

/** The register in one commit, fetching the commit if this checkout does not hold it. */
export function registerAt(root, path, commit) {
  holdCommit(root, commit);
  return JSON.parse(gitIn(root)('show', `${commit}:${path}`));
}

function holdCommit(root, commit) {
  const git = gitIn(root);
  try {
    git('cat-file', '-e', `${commit}^{commit}`);
  } catch {
    git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', commit);
  }
}

/**
 * git's name for the register's contents in each commit, or null when that commit has no register. A
 * commit that cannot be read is left out. One git process answers for all of them: there are
 * hundreds of releases, and most hold the same register.
 */
export function registerVersions(root, path, commits) {
  const found = new Map();
  const ask = (list) => {
    if (list.length === 0) return [];
    const lines = execFileSync('git', ['cat-file', '--batch-check=%(objectname)'], {
      cwd: root,
      encoding: 'utf8',
      input: list.map((c) => `${c}:${path}\n`).join(''),
      stdio: ['pipe', 'pipe', 'ignore'],
    }).split('\n');
    list.forEach((c, i) => isSha(lines[i]) && found.set(c, lines[i]));
    return list.filter((c) => !found.has(c));
  };
  const all = [...new Set(commits)].filter(isSha);
  const held = ask(all).filter((c) => {
    try {
      holdCommit(root, c);
      return true;
    } catch {
      return false;
    }
  });
  for (const c of ask(held)) found.set(c, null);
  return found;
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
 * One release: `commit`, when it started (`at`), and its `fate`:
 * - `live`: it served visitors;
 * - `maybe`: it may have, or may be about to. What it holds is protected, and it proves nothing;
 * - `unsettled`: GitHub cannot say. It is named in a note and the release job decides;
 * - `never`: it served nobody.
 *
 * @typedef {{ commit: string | null, at: number, fate: 'live' | 'maybe' | 'unsettled' | 'never' }} Release
 * @typedef {{ rows: Release[], reaches: (since: number) => boolean }} Releases  Rows are newest first.
 */

const newestFirst = (rows) => rows.sort((a, b) => b.at - a.at);

/** Every deployment on the list the release job saved. @returns {Releases} */
export function releasesOnDigitalOcean(record) {
  const list = Array.isArray(record?.deployments) ? record.deployments : [];
  const rows = list.map((d) => ({
    commit: isSha(d?.commit) ? d.commit : null,
    at: moment(d?.createdAt),
    fate: WAS_LIVE.has(d?.phase) ? 'live' : NEVER_LIVE.has(d?.phase) ? 'never' : 'maybe',
  }));
  if (rows.length === 0 || rows.some((d) => !Number.isFinite(d.at))) {
    throw new Error("DigitalOcean's list of deployments could not be read");
  }
  return { rows: newestFirst(rows), reaches: (since) => rows.some((d) => d.at < since) };
}

/**
 * GitHub's "Deploy Production" runs since `since`. Asking about each run costs a request, so runs of
 * the same register (`versionsOf`) are asked about newest first, only until one of them was live.
 *
 * @param {object} options
 * @param {number} options.since
 * @param {typeof fetch} options.get
 * @param {string} [options.token]
 * @param {number} options.now
 * @param {(commits: string[]) => Map<string, string | null>} options.versionsOf  see registerVersions
 * @param {{ commit: string, at: number }[]} options.versions  main's versions of the register
 * @returns {Promise<Releases>}
 */
export async function releasesOnGitHub({ since, now, get, token, versionsOf, versions }) {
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
  /** Every item on every page, each once. A page sent twice, or a missing one, is not a full list. */
  const readAll = async (url, field, tooMany) => {
    const items = new Map();
    // GitHub lists at most 1,000 items for one search.
    for (let page = 1; page <= 10; page += 1) {
      const body = await read(`${url}&per_page=100&page=${page}`);
      const { total_count: total, [field]: list } = body ?? {};
      if (!Array.isArray(list) || !Number.isInteger(total) || total < 0) {
        throw new Error("GitHub's record of releases could not be read");
      }
      if (total > 1000 && tooMany) return tooMany();
      for (const item of list) {
        if (!Number.isInteger(item?.id)) throw new Error("GitHub's record of releases could not be read");
        items.set(item.id, item);
      }
      if (items.size >= total) return [...items.values()];
      if (list.length === 0) break;
    }
    throw new Error("GitHub's record of releases is incomplete");
  };
  /** The runs between two moments, in halves when there are more than one search can list. */
  const runsBetween = async (from, to) => {
    const iso = (at) => new Date(at).toISOString();
    const created = encodeURIComponent(`${iso(from)}..${iso(to)}`);
    return readAll(`${api}/workflows/deploy-production.yml/runs?created=${created}`, 'workflow_runs', async () => {
      const middle = Math.floor((from + to) / 2);
      if (to - from < 60_000) throw new Error("GitHub's record of releases is incomplete");
      return [...(await runsBetween(from, middle)), ...(await runsBetween(middle, to))];
    });
  };
  // A day past now, because clocks differ. A run on the line between two halves is listed twice.
  const listed = new Map((await runsBetween(since, now + DAY)).map((run) => [run.id, run]));
  const runs = [...listed.values()]
    .filter((run) => run.conclusion !== 'skipped')
    .map((run) => {
      // A run started by CI names the commit it released in its title; its own head is main's newest.
      const named = / for ([a-f0-9]{40})$/.exec(run.display_title ?? '')?.[1];
      const at = moment(run.created_at);
      if (!Number.isFinite(at)) throw new Error("GitHub's record of releases could not be read");
      // A run started by hand releases whatever main holds when it gets there, which GitHub does not
      // record. If main took a new register while it ran, any of them may be the one released.
      const ended = moment(run.updated_at);
      const during = named
        ? []
        : versions.filter((v) => v.at > at && !(v.at > ended)).map((v) => v.commit);
      const commit = named ?? (isSha(run.head_sha) ? run.head_sha : null);
      return { id: run.id, at, commit, during };
    });
  const rows = [];
  const live = new Set();
  const versionOf = versionsOf(runs.map((run) => run.commit).filter(Boolean));
  for (const { id, at, commit, during } of newestFirst(runs)) {
    // Undefined when the commit cannot be read. It is still listed, and whoever needs its register
    // finds that out.
    const version = versionOf.get(commit);
    if (version === null && during.length === 0) continue; // from before there was a register
    if (during.length === 0 && version && live.has(version)) continue;
    // The live smoke is a later job: it can turn a run red after the site was updated.
    const jobs = await readAll(`${api}/runs/${id}/jobs?filter=all`, 'jobs');
    const released = jobs.some((job) => job.name === 'Deploy to DigitalOcean' && job.conclusion === 'success');
    if (!released) rows.push({ commit, at, fate: 'unsettled' });
    else if (during.length > 0) {
      for (const c of [commit, ...during]) rows.push({ commit: c, at, fate: 'maybe' });
    } else {
      rows.push({ commit, at, fate: 'live' });
      if (version) live.add(version);
    }
  }
  return { rows, reaches: () => true };
}

/** Deployments are looked for from a day before the register in question reached main: clocks differ. */
export const lookBackFrom = (at) => at - DAY;
