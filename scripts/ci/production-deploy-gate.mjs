#!/usr/bin/env node
/**
 * Production deploy gate for CARSI (Phill, 22/11/2026: "Wait for green").
 *
 * DigitalOcean App Platform auto-deploy (deploy_on_push) used to ship every merge to
 * main before GitHub CI finished. With auto-deploy off, .github/workflows/deploy-production.yml
 * is the only automatic path to production, and it uses this script to decide:
 *
 *   checks <sha>                    exit 0 only when main's own push CI run for <sha> succeeded
 *                                   and every required check in that run passed
 *   decide <sha> <phase> <commit>   print wait|cancel|live|failed for an in-flight deployment
 *   wait-health <sha> [secs]        exit 0 once HEALTH_URL reports build.commit === <sha>
 *   key                             exit 0 only when DigitalOcean accepts DO_TOKEN for DO_APP_ID
 *   behind                          exit 0 only when live runs the head of main; 1 when a merge has
 *                                   waited too long; 2 when it cannot tell; 3 when still on its way
 *
 * Fail closed: a missing, skipped, cancelled or still-running check is not a pass, and an
 * unreachable or unparseable health response is not a match.
 */
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The required status checks on main that come from GitHub Actions (branch protection). */
export const REQUIRED_CHECKS = Object.freeze([
  'Secret Scan',
  'Dependency Verification',
  'Unit Tests',
  'Frontend Tests',
  'Build Check',
  'E2E Tests',
]);

const SHA_RE = /^[a-f0-9]{40}$/;

/**
 * Decide whether every required check passed on one commit.
 * A re-run creates a second check run with the same name; the newest one (highest id) wins.
 *
 * @param {Array<{id:number,name:string,status:string,conclusion:string|null}>} checkRuns
 * @param {readonly string[]} required
 */
export function evaluateRequiredChecks(checkRuns, required = REQUIRED_CHECKS) {
  const latest = new Map();
  for (const run of checkRuns) {
    const prev = latest.get(run.name);
    if (!prev || run.id > prev.id) latest.set(run.name, run);
  }
  const missing = [];
  const notPassed = [];
  for (const name of required) {
    const run = latest.get(name);
    if (!run) missing.push(name);
    else if (run.status !== 'completed' || run.conclusion !== 'success') {
      notPassed.push(`${name} (${run.status}/${run.conclusion ?? 'none'})`);
    }
  }
  return { ok: missing.length === 0 && notPassed.length === 0, missing, notPassed };
}

const FAILED_PHASES = new Set(['ERROR', 'CANCELED', 'SUPERSEDED']);

/**
 * What to do with an in-flight DigitalOcean deployment of the checked commit <sha>.
 * DigitalOcean builds the head of main when the deployment starts, so if main moved after
 * the checks ran, the deployment carries a different commit: it must be cancelled before it
 * goes live, never discovered afterwards.
 *
 *   wait    keep polling (commit not resolved yet, or it is <sha> and not yet ACTIVE)
 *   cancel  the deployment resolved a different commit and is not live yet: cancel it, fail
 *   live    ACTIVE with exactly <sha>
 *   failed  anything else (ended without going live, or went live with an unverified commit)
 *
 * @param {{phase?: string, commit?: string|null}} deployment
 * @param {string} sha
 */
export function deploymentDecision({ phase, commit }, sha) {
  const resolved = SHA_RE.test(commit ?? '') ? commit : null;
  if (FAILED_PHASES.has(phase)) return 'failed';
  if (resolved && resolved !== sha) return phase === 'ACTIVE' ? 'failed' : 'cancel';
  if (phase === 'ACTIVE') return resolved === sha ? 'live' : 'failed';
  return 'wait';
}

/** The commit a /api/health body reports, or null when it reports none or is malformed. */
export function healthCommit(body) {
  const commit = body && typeof body === 'object' ? body.build?.commit : null;
  return typeof commit === 'string' && SHA_RE.test(commit) ? commit : null;
}

/**
 * The CI run that counts for <sha>: the newest run of the CI workflow for a push to main at
 * exactly that commit. Check runs on the same SHA from a pull request, a branch push or a
 * manual dispatch are not evidence that main's own CI passed.
 *
 * @param {Array<{id:number,head_sha:string,event:string,head_branch:string,status:string,conclusion:string|null,check_suite_id:number}>} workflowRuns
 * @param {string} sha
 */
export function mainPushRunVerdict(workflowRuns, sha) {
  const run = workflowRuns
    .filter((r) => r.head_sha === sha && r.event === 'push' && r.head_branch === 'main')
    .sort((a, b) => b.id - a.id)[0];
  if (!run) return { ok: false, reason: 'no CI run for a push to main at this commit', run: null };
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    return {
      ok: false,
      reason: `main push CI run ${run.id} is ${run.status}/${run.conclusion ?? 'none'}`,
      run,
    };
  }
  return { ok: true, reason: `main push CI run ${run.id} succeeded`, run };
}

/**
 * What DigitalOcean's answer to a read of the app says about the release key. On 25/12/2026 the key
 * had stopped working some time after the 21/12 release, and nobody knew until a merge failed to go live.
 *
 * @param {number} status HTTP status of GET /v2/apps/<id>
 */
export function keyVerdict(status) {
  if (status === 200)
    return { ok: true, code: 0, message: 'DigitalOcean accepts the release key.' };
  if (status === 401) {
    return {
      ok: false,
      code: 1,
      message:
        'DigitalOcean REFUSED the release key (401): it has expired or been revoked. Nothing can go live until Phill replaces it. Steps: .github/SECRETS.md, section 3.',
    };
  }
  if (status === 403 || status === 404) {
    return {
      ok: false,
      code: 1,
      message: `The release key works but cannot see the CARSI app (${status}). It needs the app permissions listed in .github/SECRETS.md, section 3.`,
    };
  }
  return {
    ok: false,
    code: 2,
    message: `Could not check the release key: DigitalOcean answered ${status}.`,
  };
}

/** A DigitalOcean key is one unbroken word. Anything else was pasted wrongly and is never sent or shown. */
export function keyLooksRight(token) {
  return /^[\w-]{20,}$/.test(token ?? '');
}

/** Time a merge is given to pass CI and go live before live counts as behind. */
export const RELEASE_GRACE_MINUTES = 120;

/**
 * Is the live site running the head of main? A failed or refused deploy leaves it behind, and the
 * red run is easy to miss, so this asks the live site itself.
 *
 * `waitingSince` is when GitHub recorded the push of the OLDEST merge that is not live, so a newer
 * merge never restarts the clock.
 *
 * @param {{mainSha: string, liveSha: string|null, waitingSince: string|null, now: number}} state
 */
export function behindVerdict({ mainSha, liveSha, waitingSince, now }) {
  if (SHA_RE.test(mainSha ?? '') && mainSha === liveSha) {
    return { code: 0, message: `Live runs the newest merge (${mainSha.slice(0, 7)}).` };
  }
  const minutes = Math.floor((now - Date.parse(waitingSince ?? '')) / 60_000);
  if (!SHA_RE.test(mainSha ?? '') || !liveSha || !(minutes >= -5)) {
    return { code: 2, message: 'Could not tell whether the live site is up to date.' };
  }
  if (minutes < RELEASE_GRACE_MINUTES) {
    return {
      code: 3,
      message: `A merge from ${minutes} minutes ago is still on its way to the live site.`,
    };
  }
  return {
    code: 1,
    message: `LIVE IS BEHIND: a merge has waited ${minutes} minutes and carsi.com.au still runs ${liveSha.slice(0, 7)}, not ${mainSha.slice(0, 7)}. Open the newest "Deploy Production" run to see why.`,
  };
}

/** Pages of 100 main pushes to walk back before giving up. */
export const MAX_RUN_PAGES = 20;

/**
 * When GitHub recorded the oldest push to main that is not live: the one straight after the live
 * commit. Walks back, newest first, until it meets the live commit, and returns null (cannot tell)
 * if it never does, so a half-read history can never pass for a recent merge.
 *
 * @param {string} liveSha
 * @param {(page: number) => Promise<Array<{head_sha: string, created_at: string}>>} getPage
 */
export async function oldestWaitingPush(liveSha, getPage) {
  let oldest = null;
  for (let page = 1; page <= MAX_RUN_PAGES; page += 1) {
    const runs = await getPage(page);
    for (const run of runs) {
      if (run.head_sha === liveSha) return oldest;
      oldest = run.created_at;
    }
    if (runs.length === 0) return null;
  }
  return null;
}

async function getJson(url, token) {
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub API returned ${res.status} for ${new URL(url).pathname}`);
  return res.json();
}

async function listAll(url, key, token) {
  const items = [];
  for (let page = 1; page <= 10; page += 1) {
    const data = await getJson(`${url}&per_page=100&page=${page}`, token);
    items.push(...data[key]);
    if (items.length >= data.total_count || data[key].length === 0) return items;
  }
  throw new Error(`more than 1000 ${key}; refusing to guess`);
}

/** Prints the verdict for people and for the run summary, and returns its exit code. */
function report({ code, message }) {
  if (code === 0 || code === 3) console.log(message);
  else console.log(`::error::${message}`);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${message}\n`);
  return code;
}

async function main([mode, sha, secs, ...rest]) {
  if (mode === 'key') {
    const { DO_TOKEN: token, DO_APP_ID: app } = process.env;
    if (!app) throw new Error('DO_APP_ID must be set');
    if (!keyLooksRight(token)) {
      return report({
        code: 1,
        message:
          'The release key is missing or was pasted wrongly. Nothing can go live until Phill replaces it. Steps: .github/SECRETS.md, section 3.',
      });
    }
    let res;
    try {
      res = await fetch(`https://api.digitalocean.com/v2/apps/${app}`, {
        headers: { authorization: `Bearer ${token}` },
      });
    } catch {
      // Never print the error itself: it can quote the request, and the request carries the key.
      return report({
        code: 2,
        message: 'Could not check the release key: DigitalOcean did not answer.',
      });
    }
    // The body carries the app's settings, so it is never read or printed.
    await res.body?.cancel();
    return report(keyVerdict(res.status));
  }

  if (mode === 'behind') {
    const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, HEALTH_URL: url } = process.env;
    if (!repo || !token || !url)
      throw new Error('GITHUB_REPOSITORY, GH_TOKEN and HEALTH_URL must be set');
    const api = `https://api.github.com/repos/${repo}`;
    const mainSha = (await getJson(`${api}/commits/main`, token)).sha;
    let liveSha = null;
    try {
      const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
      liveSha = res.ok ? healthCommit(await res.json()) : null;
    } catch {
      // Unreadable: behindVerdict says it could not tell.
    }
    let waitingSince = null;
    if (liveSha && liveSha !== mainSha) {
      const runs = `${api}/actions/workflows/ci.yml/runs?event=push&branch=main&per_page=100`;
      waitingSince = await oldestWaitingPush(
        liveSha,
        async (page) => (await getJson(`${runs}&page=${page}`, token)).workflow_runs
      );
    }
    return report(behindVerdict({ mainSha, liveSha, waitingSince, now: Date.now() }));
  }

  if (!SHA_RE.test(sha ?? ''))
    throw new Error(`expected a full 40-character commit SHA, got "${sha}"`);

  if (mode === 'decide') {
    const [phase, commit] = [secs, rest[0]];
    console.log(deploymentDecision({ phase, commit }, sha));
    return 0;
  }

  if (mode === 'checks') {
    const { GITHUB_REPOSITORY: repo, GH_TOKEN: token } = process.env;
    if (!repo || !token) throw new Error('GITHUB_REPOSITORY and GH_TOKEN must be set');
    const api = `https://api.github.com/repos/${repo}`;
    const runs = await listAll(
      `${api}/actions/workflows/ci.yml/runs?head_sha=${sha}&event=push&branch=main`,
      'workflow_runs',
      token
    );
    const ci = mainPushRunVerdict(runs, sha);
    if (!ci.ok) {
      console.log(JSON.stringify({ sha, ok: false, reason: ci.reason }));
      return 1;
    }
    const checkRuns = await listAll(
      `${api}/check-suites/${ci.run.check_suite_id}/check-runs?filter=latest`,
      'check_runs',
      token
    );
    const result = evaluateRequiredChecks(checkRuns);
    console.log(JSON.stringify({ sha, ci_run: ci.run.id, ...result }));
    return result.ok ? 0 : 1;
  }

  if (mode === 'wait-health') {
    const url = process.env.HEALTH_URL;
    if (!url) throw new Error('HEALTH_URL must be set');
    const deadline = Date.now() + Number(secs ?? 600) * 1000;
    let seen = null;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
        seen = res.ok ? healthCommit(await res.json()) : `HTTP ${res.status}`;
        if (seen === sha) {
          console.log(`health reports ${sha}`);
          return 0;
        }
      } catch (err) {
        seen = `error: ${err.message}`;
      }
      await new Promise((r) => setTimeout(r, 15_000));
    }
    console.error(`health never reported ${sha}; last seen: ${seen}`);
    return 1;
  }

  throw new Error(`unknown mode "${mode}"; use checks, decide, wait-health, key or behind`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err.message);
      process.exit(2);
    }
  );
}
