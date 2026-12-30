import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  RELEASE_GRACE_MINUTES,
  REQUIRED_CHECKS,
  behindVerdict,
  deploymentDecision,
  evaluateRequiredChecks,
  healthCommit,
  keyLooksRight,
  oldestWaitingPush,
  keyVerdict,
  mainPushRunVerdict,
} from '../../../scripts/ci/production-deploy-gate.mjs';

// Production deploy gate (Phill, 22/11/2026: "Wait for green"). DigitalOcean must not
// deploy on push; the deploy workflow ships main only after its required checks pass.

const root = join(__dirname, '../../..');
const readYaml = (rel: string) => parse(readFileSync(join(root, rel), 'utf8'));
const SHA = 'c3e767baa79c9a8e7cc9b86dfab29086a9974da8';
const pass = (name: string, id = 1) => ({ id, name, status: 'completed', conclusion: 'success' });
const allPass = () => REQUIRED_CHECKS.map((name, i) => pass(name, i + 1));

describe('app.yaml', () => {
  const service = readYaml('app.yaml').services.find((s: { name: string }) => s.name === 'carsi');

  it('does not deploy on push to main', () => {
    expect(service.github).toMatchObject({ branch: 'main', deploy_on_push: false });
  });

  it('binds CARSI_BUILD_SHA to the commit DigitalOcean built, at run time', () => {
    expect(service.envs).toContainEqual({
      key: 'CARSI_BUILD_SHA',
      value: '${_self.COMMIT_HASH}',
      scope: 'RUN_TIME',
    });
  });
});

describe('deploy-production workflow', () => {
  const wf = readYaml('.github/workflows/deploy-production.yml');
  const job = wf.jobs.deploy;
  const script = job.steps.map((s: { run?: string }) => s.run ?? '').join('\n');

  it('runs only after the CI workflow completes on main', () => {
    expect(wf.on.workflow_run).toEqual({
      workflows: ['CI'],
      types: ['completed'],
      branches: ['main'],
    });
    expect(Object.keys(wf.on).sort()).toEqual(['workflow_dispatch', 'workflow_run']);
    expect(job.if).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(job.if).toContain("github.event.workflow_run.event == 'push'");
  });

  it('never runs two deploys at once', () => {
    expect(wf.concurrency).toEqual({ group: 'production-deploy', 'cancel-in-progress': false });
  });

  it('checks the required checks, deploys with doctl, then waits for /api/health to report the commit', () => {
    const checks = script.indexOf('production-deploy-gate.mjs checks');
    const deploy = script.indexOf('doctl apps create-deployment');
    const health = script.indexOf('production-deploy-gate.mjs wait-health');
    expect(checks).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(checks);
    expect(health).toBeGreaterThan(deploy);
    expect(script).toContain('source_commit_hash');
  });

  it('decides on the deployment before it goes live and can cancel it', () => {
    const deploy = script.indexOf('doctl apps create-deployment');
    const decide = script.indexOf('production-deploy-gate.mjs decide');
    const cancel = script.indexOf('/deployments/$dep/cancel');
    expect(decide).toBeGreaterThan(deploy);
    expect(cancel).toBeGreaterThan(decide);
    expect(script).not.toMatch(/create-deployment[^\n]*--wait/);
  });

  it('reads the DigitalOcean token only from the named secret, inside the main-only environment', () => {
    expect(job.environment).toBe('production-deploy');
    const text = readFileSync(join(root, '.github/workflows/deploy-production.yml'), 'utf8');
    expect(text).toContain('secrets.DIGITALOCEAN_ACCESS_TOKEN');
    expect(
      text.match(/secrets\.[A-Z_]+/g)?.every((s) => s === 'secrets.DIGITALOCEAN_ACCESS_TOKEN')
    ).toBe(true);
  });

  describe('live-smoke job (Phill, 23/11/2026: Playwright on the live site after every deploy)', () => {
    const smokeJob = wf.jobs['live-smoke'];
    type Step = {
      id?: string;
      name?: string;
      if?: string;
      run?: string;
      env?: Record<string, string>;
    };
    const steps: Step[] = smokeJob?.steps ?? [];
    const smokeStep = steps.find((s) => s.run?.includes('npm run test:smoke:live'));
    const rollbackStep = steps.find((s) => s.name?.startsWith('Print rollback steps'));

    it('runs after the deploy job, only when a deploy was chosen', () => {
      expect(smokeJob.needs).toBe('deploy');
      expect(smokeJob.if).toContain("needs.deploy.result == 'success'");
      expect(smokeJob.if).toContain("needs.deploy.outputs.deploy == 'true'");
      expect(job.outputs).toMatchObject({
        deploy: '${{ steps.target.outputs.deploy }}',
        sha: '${{ steps.target.outputs.sha }}',
      });
    });

    it('smokes the live site and requires /api/health to report the deployed commit', () => {
      expect(smokeStep?.id).toBe('smoke');
      expect(smokeStep?.env).toMatchObject({
        LIVE_SMOKE_BASE_URL: 'https://carsi.com.au',
        LIVE_SMOKE_EXPECT_COMMIT: '${{ needs.deploy.outputs.sha }}',
      });
    });

    it('holds no secrets and no deploy environment (read-only)', () => {
      expect(smokeJob.environment).toBeUndefined();
      expect(JSON.stringify(smokeJob)).not.toContain('secrets.');
    });

    it('prints rollback steps only when the smoke itself failed, and never rolls back', () => {
      expect(rollbackStep?.if).toBe("failure() && steps.smoke.outcome == 'failure'");
      const commands = (rollbackStep?.run ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('echo') && !line.startsWith('#'));
      expect(commands.join('\n')).not.toMatch(/curl|doctl/);
      for (const step of steps) expect(step.run ?? '').not.toMatch(/^\s*(curl|doctl)\b/m);
    });

    it('uploads the screenshots whatever the result', () => {
      const upload = steps.find((s) =>
        (s as { uses?: string }).uses?.startsWith('actions/upload-artifact')
      );
      expect(upload?.if).toBe('always()');
    });

    // Force-push review P2: a smoke that passed, followed by a failed screenshot upload, made the
    // job print "the live site was NOT checked" and go red. The job's result must follow the
    // smoke's result only. This walks the real steps with GitHub's step rules: a step runs when
    // its `if` holds (default `success()`), a failed step fails the job unless it has
    // `continue-on-error`, and a step skipped by its `if` has outcome `skipped`.
    type Outcome = 'success' | 'failure';
    function runJob(fail: (step: Step) => boolean) {
      let jobFailed = false;
      const outcomes: Record<string, string> = {};
      const ran: string[] = [];
      for (const step of steps as Array<Step & { 'continue-on-error'?: boolean }>) {
        const cond = (step.if ?? 'success()')
          .replace(/\bfailure\(\)/g, String(jobFailed))
          .replace(/\bsuccess\(\)/g, String(!jobFailed))
          .replace(/\balways\(\)/g, 'true')
          .replace(/steps\.(\w+)\.outcome/g, (_m, id: string) =>
            JSON.stringify(outcomes[id] ?? 'skipped')
          )
          .replace(/==/g, '===')
          .replace(/!===/g, '!==');
        expect(cond, `unsupported expression in step "${step.name}"`).toMatch(/^[\s\w"'!=&|()]+$/);
        const runs = Function(`return (${cond});`)() as boolean;
        if (!runs) {
          if (step.id) outcomes[step.id] = 'skipped';
          continue;
        }
        ran.push(step.name ?? '');
        // A report step always ends in `exit 1`: running it fails the job.
        const outcome: Outcome =
          fail(step) || /^\s*exit 1\s*$/m.test(step.run ?? '') ? 'failure' : 'success';
        if (step.id) outcomes[step.id] = outcome;
        if (outcome === 'failure' && !step['continue-on-error']) jobFailed = true;
      }
      return { result: jobFailed ? 'failure' : 'success', ran };
    }
    const isUpload = (s: Step) =>
      Boolean((s as { uses?: string }).uses?.startsWith('actions/upload-artifact'));
    const notChecked = (ran: string[]) =>
      ran.some((n) => n.startsWith('Report that the live site was not checked'));
    const rollback = (ran: string[]) => ran.some((n) => n.startsWith('Print rollback steps'));

    it('smoke passed but the screenshot upload failed: job is green and does not say "not checked"', () => {
      const { result, ran } = runJob(isUpload);
      expect(notChecked(ran)).toBe(false);
      expect(rollback(ran)).toBe(false);
      expect(result).toBe('success');
    });

    it('a setup step failed before the smoke: reports "not checked" and the job is red', () => {
      const { result, ran } = runJob((s) => s.run === 'npm ci');
      expect(notChecked(ran)).toBe(true);
      expect(rollback(ran)).toBe(false);
      expect(result).toBe('failure');
    });

    it('the smoke failed: prints rollback steps, not "not checked", and the job is red', () => {
      const { result, ran } = runJob((s) => s.id === 'smoke');
      expect(rollback(ran)).toBe(true);
      expect(notChecked(ran)).toBe(false);
      expect(result).toBe('failure');
    });

    it('everything passed: the job is green and no report step runs', () => {
      const { result, ran } = runJob(() => false);
      expect(notChecked(ran) || rollback(ran)).toBe(false);
      expect(result).toBe('success');
    });
  });

  it('requires exactly the check names the CI workflow produces', () => {
    const ciNames = Object.values(readYaml('.github/workflows/ci.yml').jobs).map(
      (j) => (j as { name?: string }).name
    );
    for (const name of REQUIRED_CHECKS) expect(ciNames).toContain(name);
  });
});

// GP-779 (23/11/2026): eight Deploy Production runs in a row found main had moved on, deployed
// nothing, and still concluded success, so live sat on an old commit behind a list of green runs.
// These tests RUN the deploy job's shell steps (stub `gh`, real bash) the way GitHub would on the
// refusal path, and require the job to fail with a plain summary line. DEPLOY_WORKFLOW_PATH points
// them at another copy of the workflow (the Done negative control runs them against the old one).
describe('deploy job when the gate refuses', () => {
  type Step = {
    id?: string;
    name?: string;
    if?: string;
    run?: string;
    uses?: string;
    env?: Record<string, string>;
  };
  const wfPath =
    process.env.DEPLOY_WORKFLOW_PATH ?? join(root, '.github/workflows/deploy-production.yml');
  const wf = parse(readFileSync(wfPath, 'utf8'));
  const steps: Step[] = wf.jobs.deploy.steps;

  /** Run the deploy job's shell steps on GitHub's rules until a step fails or one needs the network. */
  function simulate(runSha: string, mainSha: string) {
    const dir = mkdtempSync(join(tmpdir(), 'deploy-gate-'));
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho ${mainSha}\n`, { mode: 0o755 });
    const summary = join(dir, 'summary.md');
    writeFileSync(summary, '');
    const outputs: Record<string, Record<string, string>> = {};
    const expr = (value: string) =>
      value.replace(/\$\{\{\s*([^}]+?)\s*\}\}/g, (_, e: string) => {
        if (e === 'github.event.workflow_run.head_sha') return runSha;
        const m = /^steps\.(\w+)\.outputs\.(\w+)$/.exec(e);
        return m ? (outputs[m[1]]?.[m[2]] ?? '') : '';
      });
    const ran: string[] = [];
    for (const step of steps) {
      if (step.uses) continue;
      if (step.if) {
        const m = /^steps\.(\w+)\.outputs\.(\w+) (==|!=) '([^']*)'$/.exec(step.if.trim());
        if (!m) throw new Error(`unhandled if: ${step.if}`);
        const actual = outputs[m[1]]?.[m[2]] ?? '';
        if ((actual === m[4]) !== (m[3] === '==')) continue;
        // A step on the deploy path needs GitHub, Node and DigitalOcean; the simulation stops here.
        if (m[3] === '==' && m[4] === 'true')
          return {
            conclusion: 'reached-deploy',
            outputs,
            ran,
            summary: readFileSync(summary, 'utf8'),
          };
      }
      const out = join(dir, `out-${ran.length}`);
      writeFileSync(out, '');
      const env: Record<string, string> = {
        PATH: `${bin}:/usr/bin:/bin`,
        GITHUB_OUTPUT: out,
        GITHUB_STEP_SUMMARY: summary,
        GITHUB_REPOSITORY: 'CleanExpo/CARSI',
      };
      for (const [k, v] of Object.entries(step.env ?? {})) env[k] = expr(String(v));
      const result = spawnSync('bash', ['-e', '-c', expr(step.run ?? '')], {
        env,
        encoding: 'utf8',
      });
      ran.push(step.name ?? step.id ?? '?');
      if (step.id) {
        outputs[step.id] = Object.fromEntries(
          readFileSync(out, 'utf8')
            .split('\n')
            .filter((l) => l.includes('='))
            .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])
        );
      }
      if (result.status !== 0) {
        return {
          conclusion: 'failure',
          outputs,
          ran,
          summary: readFileSync(summary, 'utf8'),
          stdout: result.stdout,
        };
      }
    }
    return { conclusion: 'success', outputs, ran, summary: readFileSync(summary, 'utf8') };
  }

  const OLD = '6b9bf861a7f1b111b1e71df7ae796c16a3365036';
  const HEAD = 'beb272505d9aa2e6f65ff340c014376508a87dee';

  it('a refused deploy never concludes success', () => {
    const job = simulate(OLD, HEAD);
    expect(job.outputs.target?.deploy).toBe('false');
    expect(job.conclusion).toBe('failure');
  });

  it('says plainly in the run summary that nothing was deployed, naming both commits', () => {
    const job = simulate(OLD, HEAD);
    expect(job.summary).toContain('NOT DEPLOYED');
    expect(job.summary).toContain(OLD);
    expect(job.summary).toContain(HEAD);
    expect(job.stdout).toContain('::error::NOT DEPLOYED');
  });

  it('goes on to the checks and the deploy when the commit is still the head of main (refusal step skipped)', () => {
    const job = simulate(HEAD, HEAD);
    expect(job.conclusion).toBe('reached-deploy');
    expect(job.outputs.target).toMatchObject({ deploy: 'true', sha: HEAD });
    expect(job.summary).not.toContain('NOT DEPLOYED');
  });

  /**
   * RUN the release step with stubs: `gh` answers the head of main, `doctl` records every call and
   * reports `live` as already live (so a passing path makes no deployment), `node` (the health
   * wait) succeeds. Nothing reaches GitHub or DigitalOcean.
   */
  function runRelease(sha: string, mainNow: string, live: string) {
    const release = steps.find((s) => s.id === 'release');
    expect(release?.run, 'the deploy job has a release step').toBeTruthy();
    const dir = mkdtempSync(join(tmpdir(), 'deploy-release-'));
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    const calls = join(dir, 'doctl-calls');
    writeFileSync(calls, '');
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho ${mainNow}\n`, { mode: 0o755 });
    writeFileSync(
      join(bin, 'doctl'),
      `#!/bin/sh\necho "$*" >> '${calls}'\n` +
        `case "$*" in "apps get "*) echo '[{"active_deployment":{"id":"dep-1","services":[{"source_commit_hash":"${live}"}]}}]' ;; *) echo dep-2 ;; esac\n`,
      { mode: 0o755 }
    );
    writeFileSync(join(bin, 'node'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const summary = join(dir, 'summary.md');
    const output = join(dir, 'output');
    writeFileSync(summary, '');
    writeFileSync(output, '');
    const result = spawnSync('bash', ['-e', '-c', release!.run!], {
      encoding: 'utf8',
      env: {
        PATH: `${bin}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`,
        SHA: sha,
        FORCE: 'false',
        DO_TOKEN: 'not-a-token',
        GH_TOKEN: 'not-a-token',
        DO_APP_ID: 'app-under-test',
        GITHUB_REPOSITORY: 'CleanExpo/CARSI',
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      },
    });
    return {
      status: result.status,
      summary: readFileSync(summary, 'utf8'),
      doctl: readFileSync(calls, 'utf8'),
    };
  }

  it('refuses before any DigitalOcean call when main moved after the checks (refusal reaches no build)', () => {
    const run = runRelease(OLD, HEAD, OLD);
    expect(run.status).not.toBe(0);
    expect(run.summary).toContain(`NOT DEPLOYED: main moved to ${HEAD}`);
    expect(run.doctl).toBe('');
  });

  it('carries on to DigitalOcean when main is still the checked commit', () => {
    const run = runRelease(HEAD, HEAD, HEAD);
    expect(run.status).toBe(0);
    expect(run.summary).not.toContain('NOT DEPLOYED');
    expect(run.doctl).toContain('apps get');
    expect(run.doctl).not.toContain('create-deployment');
  });

  // GP-884 (25/12/2026, run 51742512308): one status read during the build came back as doctl's error
  // object instead of a list, jq stopped the step, and a release that did go live showed as failed
  // with its live smoke skipped. These RUN the release step against a scripted list of replies.
  describe('watching the deployment when DigitalOcean gives an unreadable reply (GP-884)', () => {
    const OTHER = 'a'.repeat(40);
    /** Reconstructed, not captured (the run's log holds no reply body): doctl's `-o json` error shape,
     *  `outputErrors` in its commands/errors.go, printed on stdout with exit code 1. */
    const ERROR_OBJECT =
      '{"errors":[{"detail":"GET https://api.digitalocean.com/v2/apps/app-under-test/deployments/dep-2: 503 Service Unavailable"}]}';
    const status = (phase: string, commit = '') =>
      JSON.stringify([
        { id: 'dep-2', phase, services: [{ name: 'carsi', source_commit_hash: commit }] },
      ]);
    type Reply = string | { body: string; exit: number };
    const failedRead: Reply = { body: ERROR_OBJECT, exit: 1 };

    /** Each read takes the next reply; the last one repeats. The time limit is `limitSeconds`. */
    function watch(
      replies: Reply[],
      limitSeconds = 60,
      { list = '[]', listExit = 0, creditCheck = 0, live = OLD, force = 'false', mainAfterCheck = HEAD, appAfterCheck = null as string | null } = {}
    ) {
      const script = steps.find((s) => s.id === 'release')?.run ?? '';
      expect(script).toContain('SECONDS + 1800');
      const dir = mkdtempSync(join(tmpdir(), 'deploy-watch-'));
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      const calls = join(dir, 'calls');
      const reads = join(dir, 'reads');
      const summary = join(dir, 'summary.md');
      const output = join(dir, 'output');
      for (const file of [calls, reads, summary, output]) writeFileSync(file, '');
      replies.forEach((reply, i) => {
        const { body, exit } = typeof reply === 'string' ? { body: reply, exit: 0 } : reply;
        writeFileSync(join(dir, `reply-${i + 1}`), body);
        writeFileSync(join(dir, `exit-${i + 1}`), String(exit));
      });
      const order = join(dir, 'order');
      writeFileSync(order, '');
      writeFileSync(join(dir, 'record'), 'null');
      writeFileSync(join(dir, 'list'), list);
      const stub = (name: string, body: string) =>
        writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      // Main may move while the credit check runs.
      stub('gh', `if grep -q 'credit check' '${order}'; then echo ${mainAfterCheck}; else echo ${HEAD}; fi`);
      stub('sleep', 'exit 0');
      stub('curl', `echo "curl $*" >> '${calls}'`);
      stub(
        'doctl',
        `case "$*" in
          "apps get-deployment "*)
            echo read >> '${reads}'
            n=$(($(wc -l < '${reads}')))
            [ "$n" -le ${replies.length} ] || n=${replies.length}
            cat "${dir}/reply-$n"
            exit "$(cat "${dir}/exit-$n")" ;;
          "apps list-deployments "*) cat "${dir}/list"; exit ${listExit} ;;
          "apps get "*)
            if ${appAfterCheck !== null} && grep -q 'credit check' '${order}'; then echo '${appAfterCheck?.startsWith('{') ? `[${appAfterCheck}]` : appAfterCheck}'
            else echo '[{"active_deployment":{"id":"dep-1","services":[{"source_commit_hash":"${live}"}]}}]'; fi ;;
          "apps create-deployment "*) echo create >> '${order}'; echo dep-2 ;;
        esac`
      );
      // The real decision rules; only the wait for the live site is a stub.
      stub(
        'node',
        `if [ "$1" = candidate/scripts/check-cec-approvals.mjs ]; then
          echo "credit check CI=$CI" >> '${order}'; cat "$CEC_RELEASE_RECORD" > "${dir}/record"; exit ${creditCheck}
        fi
        if [ "$2" = wait-health ]; then echo "wait-health $3" >> '${calls}'; exit 0; fi\nexec '${process.execPath}' "$@"`
      );
      const result = spawnSync(
        'bash',
        ['-e', '-c', script.replace('SECONDS + 1800', `SECONDS + ${limitSeconds}`)],
        {
          cwd: root,
          encoding: 'utf8',
          timeout: 14_000,
          env: {
            PATH: `${bin}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`,
            SHA: HEAD,
            FORCE: force,
            DO_TOKEN: 'not-a-token',
            GH_TOKEN: 'not-a-token',
            DO_APP_ID: 'app-under-test',
            HEALTH_URL: 'https://carsi.com.au/api/health',
            GITHUB_REPOSITORY: 'CleanExpo/CARSI',
            GITHUB_OUTPUT: output,
            GITHUB_STEP_SUMMARY: summary,
            RUNNER_TEMP: dir,
          },
        }
      );
      return {
        status: result.status,
        log: result.stdout + result.stderr,
        summary: readFileSync(summary, 'utf8'),
        calls: readFileSync(calls, 'utf8'),
        reads: readFileSync(reads, 'utf8').split('\n').length - 1,
        order: readFileSync(order, 'utf8').trim().split('\n'),
        record: JSON.parse(readFileSync(join(dir, 'record'), 'utf8')),
      };
    }

    /** GitHub's own rule for the live-smoke job, given how the release step ended. */
    function smokeRuns(releaseStatus: number | null) {
      const condition = String(wf.jobs['live-smoke'].if)
        .replace('needs.deploy.result', JSON.stringify(releaseStatus === 0 ? 'success' : 'failure'))
        .replace('needs.deploy.outputs.deploy', "'true'")
        .replace(/==/g, '===');
      expect(condition).toMatch(/^[\s\w"'=&]+$/);
      return Function(`return (${condition});`)() as boolean;
    }

    it.each<[string, Reply]>([
      ["doctl's error object, exit 1 (the fault of 25/12/2026)", failedRead],
      ['an error object with exit 0', ERROR_OBJECT],
      ['nothing at all', ''],
      ['a failed read that prints nothing', { body: '', exit: 1 }],
      ['text that is not JSON', '<html>502 Bad Gateway</html>'],
      ['a reply cut short', '[{"phase":"ACTIVE","services":[{"source_com'],
      ['an empty list', '[]'],
      ['null', 'null'],
      ['a list of the wrong thing', '["ACTIVE"]'],
      ['a deployment with no phase or commit', '[{}]'],
      ['a good-looking reply from a failed read', { body: status('ACTIVE', HEAD), exit: 1 }],
    ])('asks again after an unreadable reply, then runs the live smoke: %s', (_name, bad) => {
      const run = watch([status('BUILDING', HEAD), bad, status('ACTIVE', HEAD)]);
      expect(run.log).toContain('could not be read');
      expect(run.status).toBe(0);
      expect(run.reads).toBe(3);
      expect(run.calls).toBe(`wait-health ${HEAD}\n`);
      expect(run.summary).toContain(`LIVE: https://carsi.com.au/api/health reports ${HEAD}`);
      expect(smokeRuns(run.status)).toBe(true);
    });

    it('keeps watching through a long run of unreadable replies, and warns once for the run', () => {
      const run = watch([...Array<Reply>(8).fill(failedRead), status('ACTIVE', HEAD)]);
      expect(run.status).toBe(0);
      expect(run.log.match(/::warning::/g)).toHaveLength(1);
    });

    it('never prints an unreadable reply: the real one carries the app settings', () => {
      const run = watch([
        `[{"phase":"BUILDING","spec":{"envs":[{"value":"PLANTED-VALUE"}]},"serv`,
        '["PLANTED-VALUE"]',
        '[{"phase":{"x":"PLANTED-VALUE"}}]',
        { body: '[{"spec":"PLANTED-VALUE"}]', exit: 1 },
        status('ACTIVE', HEAD),
      ]);
      expect(run.status).toBe(0);
      expect(run.reads).toBe(5);
      expect(run.log + run.summary).not.toContain('PLANTED-VALUE');
      expect(run.log).not.toContain('jq:');
    });

    it('never holds the reply in a shell variable, where a traced shell would print it', () => {
      const script = steps.find((s) => s.id === 'release')?.run ?? '';
      expect(script).toMatch(/get-deployment "\$DO_APP_ID" "\$dep" -o json \|\s+jq /);
    });

    it('still cancels a wrong commit first seen after an unreadable reply', () => {
      const run = watch([failedRead, status('BUILDING', OTHER)]);
      expect(run.status).toBe(1);
      expect(run.calls).toMatch(/^curl .*-X POST .*\/deployments\/dep-2\/cancel\n$/);
      expect(smokeRuns(run.status)).toBe(false);
    });

    it.each([
      ['no phase', status('', OTHER)],
      ['a phase that is not text', status('', OTHER).replace('"phase":""', '"phase":1')],
    ])('still cancels a wrong commit when the reply names it but has %s', (_name, reply) => {
      const run = watch([reply]);
      expect(run.status).toBe(1);
      expect(run.calls).toContain('/deployments/dep-2/cancel');
    });

    it.each([
      ['ERROR', HEAD],
      ['CANCELED', ''],
      ['ACTIVE', OTHER],
      ['ACTIVE', ''],
    ])('still fails when the deployment is %s "%s" after an unreadable reply', (phase, commit) => {
      const run = watch([failedRead, status(phase, commit)]);
      expect(run.status).toBe(1);
      expect(run.log).toContain(`ended as ${phase}`);
      expect(run.calls).toBe('');
      expect(smokeRuns(run.status)).toBe(false);
    });

    it('never counts unreadable replies as live: at the time limit it fails and says it does not know', () => {
      const run = watch([failedRead], 3);
      expect(run.status).toBe(1);
      expect(run.reads).toBeGreaterThan(1);
      expect(run.log).toContain('::error::RELEASE STATE UNKNOWN');
      expect(run.summary).toContain('RELEASE STATE UNKNOWN');
      expect(run.summary).not.toContain('LIVE:');
      expect(run.calls).toBe('');
      expect(smokeRuns(run.status)).toBe(false);
    });

    // GP-912: CI compared the credit register with live, but a retry can come days later and another
    // release can have gone live in between, so the job compares again just before it asks for a build.
    describe('the credit register is compared again before anything is sent', () => {
      const LIST = JSON.stringify([
        {
          id: 'dep-1',
          phase: 'ACTIVE',
          created_at: '2026-12-28T00:00:00Z',
          spec: { envs: [{ value: 'PLANTED-VALUE' }] },
          services: [{ name: 'carsi', source_commit_hash: OLD }],
        },
      ]);

      it('hands over what is live and the list of deployments, then asks for the build', () => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list: LIST });
        expect(run.status).toBe(0);
        expect(run.order).toEqual(['credit check CI=true', 'create']);
        expect(run.record).toEqual({
          live: OLD,
          deployments: [{ commit: OLD, phase: 'ACTIVE', createdAt: '2026-12-28T00:00:00Z' }],
        });
        expect(run.log).not.toContain('PLANTED-VALUE');
      });

      it('sends nothing and says so when the check refuses', () => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list: LIST, creditCheck: 1 });
        expect(run.status).toBe(1);
        expect(run.order).toEqual(['credit check CI=true']);
        expect(run.calls).toBe('');
        expect(run.summary).toContain('NOT DEPLOYED: the IICRC credit register');
        expect(run.summary).not.toContain('LIVE:');
      });

      it('asks for no build when main moved during the credit check', () => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list: LIST, mainAfterCheck: OTHER });
        expect(run.status).toBe(1);
        expect(run.order).toEqual(['credit check CI=true']);
        expect(run.calls).toBe('');
        expect(run.summary).toContain(`NOT DEPLOYED: main moved to ${OTHER}`);
        expect(run.summary).not.toContain('LIVE:');
      });

      it.each([
        ['went live', '{"active_deployment":{"id":"dep-0"}}'],
        ['started', '{"active_deployment":{"id":"dep-1"},"in_progress_deployment":{"id":"dep-3"}}'],
        ['is waiting', '{"active_deployment":{"id":"dep-1"},"pending_deployment":{"id":"dep-3"}}'],
        ['cannot be ruled out: the reply is empty', ''],
        ['cannot be ruled out: the reply is not JSON', 'Error: 500'],
      ])('asks for no build when another deployment %s during the credit check', (_name, app) => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list: LIST, appAfterCheck: app });
        expect(run.status).toBe(1);
        expect(run.order).toEqual(['credit check CI=true']);
        expect(run.calls).toBe('');
        expect(run.summary).toContain('NOT DEPLOYED: another deployment started or went live');
        expect(run.summary).not.toContain('LIVE:');
      });

      it('compares again on a forced release of what is already live', () => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list: LIST, live: HEAD, force: 'true' });
        expect(run.status).toBe(0);
        expect(run.order).toEqual(['credit check CI=true', 'create']);
      });

      it.each([
        ['a failed read', LIST, 1],
        ["doctl's error object", ERROR_OBJECT, 0],
        ['nothing', '', 0],
        ['two lists', LIST + LIST, 0],
      ])('hands over "no list" after %s, never an empty one', (_name, list, listExit) => {
        const run = watch([status('ACTIVE', HEAD)], 60, { list, listExit });
        expect(run.record).toEqual({ live: OLD, deployments: null });
        expect(run.log).not.toContain('jq:');
      });

      it('checks out the commit being released, with its history, before the release step', () => {
        const at = steps.findIndex((s) => s.name === 'Checkout the commit being released');
        const step = steps[at] as Step & { with: Record<string, unknown> };
        expect(at).toBeGreaterThan(-1);
        expect(at).toBeLessThan(steps.findIndex((s) => s.id === 'release'));
        expect(step.with).toMatchObject({
          ref: '${{ steps.target.outputs.sha }}',
          path: 'candidate',
          'fetch-depth': 0,
          'persist-credentials': false,
        });
        expect(String(step.with['sparse-checkout']).trim().split('\n')).toEqual([
          'scripts',
          'data/seed',
          'src/lib/seed',
          'config/fixtures',
        ]);
      });

      // The check runs from that partial checkout, with nothing installed. A file it imports from
      // anywhere else would stop every release.
      it('checks out every file the credit check needs', () => {
        const step = steps.find((s) => s.name === 'Checkout the commit being released') as Step & {
          with: Record<string, unknown>;
        };
        const folders = String(step.with['sparse-checkout']).trim().split('\n');
        const seen = new Set<string>();
        const visit = (file: string) => {
          if (seen.has(file)) return;
          seen.add(file);
          const source = readFileSync(join(root, file), 'utf8');
          for (const [, from] of source.matchAll(/^(?:import|export)\b[^;]*?from '([^']+)'/gm)) {
            if (from.startsWith('.')) visit(join(file, '..', from));
            else expect(from, file).toMatch(/^node:/);
          }
        };
        visit('scripts/check-cec-approvals.mjs');
        expect(seen.size).toBeGreaterThan(3);
        for (const file of seen) {
          expect(folders.some((folder) => file.startsWith(`${folder}/`)), file).toBe(true);
        }
      });
    });

    it('still names the phase when a readable deployment runs out of time', () => {
      const run = watch([status('BUILDING', HEAD)], 3);
      expect(run.status).toBe(1);
      expect(run.log).toContain('still BUILDING after 30 minutes');
    });
  });

  it('names the commit whose CI finished in the run title, not the head of main (refused runs were misread)', () => {
    expect(String(wf['run-name'])).toContain('github.event.workflow_run.head_sha');
  });
});

describe('evaluateRequiredChecks', () => {
  it('passes when every required check succeeded', () => {
    expect(evaluateRequiredChecks(allPass())).toEqual({ ok: true, missing: [], notPassed: [] });
  });

  it('fails when a required check is missing', () => {
    const r = evaluateRequiredChecks(allPass().filter((c) => c.name !== 'E2E Tests'));
    expect(r).toMatchObject({ ok: false, missing: ['E2E Tests'] });
  });

  it.each([
    ['in_progress', null],
    ['completed', 'failure'],
    ['completed', 'skipped'],
    ['completed', 'cancelled'],
    ['completed', 'neutral'],
  ])('fails when E2E Tests is %s/%s', (status, conclusion) => {
    const runs = allPass().map((c) => (c.name === 'E2E Tests' ? { ...c, status, conclusion } : c));
    expect(evaluateRequiredChecks(runs).ok).toBe(false);
  });

  it('uses the newest run of a re-run check', () => {
    const failedThenPassed = [
      ...allPass(),
      { id: 0, name: 'Unit Tests', status: 'completed', conclusion: 'failure' },
    ];
    expect(evaluateRequiredChecks(failedThenPassed).ok).toBe(true);
    const passedThenFailed = [
      ...allPass(),
      { id: 99, name: 'Unit Tests', status: 'completed', conclusion: 'failure' },
    ];
    expect(evaluateRequiredChecks(passedThenFailed).ok).toBe(false);
  });
});

describe('mainPushRunVerdict', () => {
  const run = (over: Record<string, unknown>) => ({
    id: 1,
    head_sha: SHA,
    event: 'push',
    head_branch: 'main',
    status: 'completed',
    conclusion: 'success',
    check_suite_id: 10,
    ...over,
  });

  it('accepts a successful CI run for a push to main at the commit', () => {
    expect(mainPushRunVerdict([run({})], SHA)).toMatchObject({ ok: true, run: { id: 1 } });
  });

  it('does not count successful pull-request, branch or dispatch runs on the same commit', () => {
    const others = [
      run({ id: 2, event: 'pull_request', head_branch: 'feature' }),
      run({ id: 3, event: 'push', head_branch: 'feature' }),
      run({ id: 4, event: 'workflow_dispatch' }),
    ];
    expect(mainPushRunVerdict(others, SHA).ok).toBe(false);
    expect(
      mainPushRunVerdict([...others, run({ id: 5, status: 'in_progress', conclusion: null })], SHA)
        .ok
    ).toBe(false);
    expect(mainPushRunVerdict([...others, run({ id: 5, conclusion: 'failure' })], SHA).ok).toBe(
      false
    );
  });

  it('does not count a run for another commit', () => {
    expect(mainPushRunVerdict([run({ head_sha: 'a'.repeat(40) })], SHA).ok).toBe(false);
  });

  it('uses the newest main push run', () => {
    expect(
      mainPushRunVerdict([run({ id: 1 }), run({ id: 2, conclusion: 'failure' })], SHA).ok
    ).toBe(false);
    expect(
      mainPushRunVerdict([run({ id: 2 }), run({ id: 1, conclusion: 'failure' })], SHA).ok
    ).toBe(true);
  });
});

describe('deploymentDecision', () => {
  const OTHER = 'a'.repeat(40);

  it.each([
    ['PENDING_BUILD', '', 'wait'],
    ['BUILDING', '', 'wait'],
    ['BUILDING', SHA, 'wait'],
    ['DEPLOYING', SHA, 'wait'],
    ['ACTIVE', SHA, 'live'],
    ['PENDING_BUILD', OTHER, 'cancel'],
    ['BUILDING', OTHER, 'cancel'],
    ['DEPLOYING', OTHER, 'cancel'],
    ['ACTIVE', OTHER, 'failed'],
    ['ACTIVE', '', 'failed'],
    ['ERROR', SHA, 'failed'],
    ['CANCELED', '', 'failed'],
    ['SUPERSEDED', SHA, 'failed'],
  ])('%s with commit "%s" -> %s', (phase, commit, expected) => {
    expect(deploymentDecision({ phase, commit }, SHA)).toBe(expected);
  });
});

describe('healthCommit', () => {
  it('returns the reported commit', () => {
    expect(healthCommit({ build: { commit: SHA, source: 'CARSI_BUILD_SHA' } })).toBe(SHA);
  });

  it.each([null, {}, { build: { commit: null } }, { build: { commit: 'main' } }, 'text'])(
    'returns null for %j',
    (body) => {
      expect(healthCommit(body)).toBeNull();
    }
  );
});

describe('release key (25/12/2026: it had stopped working and a merge silently stayed off the site)', () => {
  const steps = readYaml('.github/workflows/deploy-production.yml').jobs.deploy.steps as {
    name?: string;
    uses?: string;
    run?: string;
    with?: Record<string, string>;
  }[];

  it('passes only when DigitalOcean answers 200', () => {
    expect(keyVerdict(200)).toMatchObject({ ok: true, code: 0 });
    for (const status of [401, 403, 404])
      expect(keyVerdict(status)).toMatchObject({ ok: false, code: 1 });
    for (const status of [429, 500, 503])
      expect(keyVerdict(status)).toMatchObject({ ok: false, code: 2 });
  });

  it('says in plain words that the key must be replaced, and where the steps are', () => {
    expect(keyVerdict(401).message).toMatch(
      /expired or been revoked.*Phill replaces it.*SECRETS\.md/
    );
  });

  it('never sends or prints a key that was pasted wrongly', () => {
    expect(keyLooksRight(`dop_v1_${'a1'.repeat(32)}`)).toBe(true);
    const wrong = ['', undefined, 'short', `${'a'.repeat(40)}\nSECRET-LINE`, `${'a'.repeat(40)} b`];
    for (const token of wrong) expect(keyLooksRight(token)).toBe(false);
    const run = spawnSync('node', [join(root, 'scripts/ci/production-deploy-gate.mjs'), 'key'], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, DO_APP_ID: 'x', DO_TOKEN: `${'a'.repeat(40)}\nSECRET-LINE` },
    });
    expect(run.status).toBe(1);
    expect(run.stdout + run.stderr).not.toContain('SECRET-LINE');
    expect(run.stdout).toContain('pasted wrongly');
  });

  it('is checked before the release tool is installed, and that tool is a fixed version', () => {
    const key = steps.findIndex((s) => s.run?.includes('production-deploy-gate.mjs key'));
    const doctl = steps.findIndex((s) => s.uses?.startsWith('digitalocean/action-doctl@'));
    expect(key).toBeGreaterThan(-1);
    expect(doctl).toBeGreaterThan(key);
    expect(steps[doctl].with?.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('behindVerdict', () => {
  const now = Date.parse('2026-12-25T06:00:00Z');
  const OTHER = 'b18fcc4f5f024cd9e2fa1a3483be1374a27fc0ea';
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const at = (minutes: number) =>
    behindVerdict({ mainSha: SHA, liveSha: OTHER, waitingSince: ago(minutes), now });

  it('is fine only when live runs the newest merge', () => {
    expect(behindVerdict({ mainSha: SHA, liveSha: SHA, waitingSince: null, now }).code).toBe(0);
  });

  it('gives a merge time to go live without calling it fine, then calls it behind', () => {
    expect(at(RELEASE_GRACE_MINUTES - 1).code).toBe(3);
    expect(at(RELEASE_GRACE_MINUTES)).toMatchObject({
      code: 1,
      message: expect.stringContaining('LIVE IS BEHIND'),
    });
  });

  it('never calls an unreadable site, or an impossible time, up to date', () => {
    expect(behindVerdict({ mainSha: SHA, liveSha: null, waitingSince: ago(5), now }).code).toBe(2);
    expect(behindVerdict({ mainSha: SHA, liveSha: OTHER, waitingSince: null, now }).code).toBe(2);
    expect(at(-600).code).toBe(2);
  });

  describe('the clock', () => {
    /** `count` pushes waiting, newest first and a minute apart, then the live one. */
    const history = (count: number) => [
      ...Array.from({ length: count }, (_, n) => ({ head_sha: `m${n}`, created_at: ago(n + 1) })),
      { head_sha: OTHER, created_at: ago(9000) },
      { head_sha: 'older-than-live', created_at: ago(9999) },
    ];
    const pages = (runs: ReturnType<typeof history>) => async (page: number) =>
      runs.slice((page - 1) * 100, page * 100);

    it('counts from the oldest push that is not live, however many came after it', async () => {
      expect(await oldestWaitingPush(OTHER, pages(history(1)))).toBe(ago(1));
      expect(await oldestWaitingPush(OTHER, pages(history(100)))).toBe(ago(100));
      expect(await oldestWaitingPush(OTHER, pages(history(251)))).toBe(ago(251));
    });

    it('cannot tell when it never meets the live version, and never guesses from half a history', async () => {
      expect(await oldestWaitingPush('unknown', pages(history(101)))).toBeNull();
      expect(await oldestWaitingPush('unknown', async () => history(1))).toBeNull();
      const failing = async (page: number) => {
        if (page > 1) throw new Error('GitHub API returned 502');
        return history(150).slice(0, 100);
      };
      await expect(oldestWaitingPush(OTHER, failing)).rejects.toThrow('502');
    });
  });
});

describe('live-release-watch workflow', () => {
  const wf = readYaml('.github/workflows/live-release-watch.yml');

  it('reads the key only in the main-only environment, and runs each check on its own schedule', () => {
    expect(wf.jobs.key.environment).toBe('production-deploy');
    expect(JSON.stringify(wf.jobs.behind)).not.toContain('secrets.');
    const crons = wf.on.schedule.map((s: { cron: string }) => s.cron);
    for (const job of [wf.jobs.behind, wf.jobs.key]) {
      expect(crons.some((cron: string) => job.if.includes(`'${cron}'`))).toBe(true);
    }
  });

  it('may read merges and write issues, and nothing else', () => {
    expect(wf.permissions).toEqual({ actions: 'read', contents: 'read', issues: 'write' });
    for (const job of [wf.jobs.behind, wf.jobs.key]) expect(job.permissions).toBeUndefined();
  });

  const marker = (kind: string) => `<!-- carsi-release-watch:${kind} -->`;
  const bot = 'github-actions[bot]';
  type Issue = { number: number; login: string; body: string; pull_request?: object };

  /** Runs the alert script with a stub check and a stub `gh` that records what it was asked to do. */
  function alert(code: number, open: Issue[], ghFails = false) {
    const dir = mkdtempSync(join(tmpdir(), 'release-alert-'));
    const calls = join(dir, 'calls');
    writeFileSync(calls, '');
    const issues = open.map(({ login, ...rest }) => ({ ...rest, user: { login } }));
    // `gh api --paginate` prints one JSON array per page.
    writeFileSync(
      join(dir, 'issues.json'),
      JSON.stringify(issues.slice(0, 1)) + JSON.stringify(issues.slice(1))
    );
    writeFileSync(
      join(dir, 'node'),
      `#!/bin/sh\necho check >> '${calls}'\necho '::error::a problem'\nexit ${code}\n`,
      {
        mode: 0o755,
      }
    );
    writeFileSync(
      join(dir, 'gh'),
      `#!/bin/sh\nif [ "$1 $2" = 'api --paginate' ]; then cat '${dir}/issues.json'; exit ${ghFails ? 1 : 0}; fi\n` +
        `case "$2" in create) echo "create $6" >> '${calls}' ;; *) echo "$2 $3" >> '${calls}' ;; esac\n`,
      { mode: 0o755 }
    );
    const result = spawnSync('bash', [join(root, 'scripts/ci/release-alert.sh'), 'key', 'Key'], {
      encoding: 'utf8',
      env: {
        PATH: `${dir}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin`,
        GITHUB_REPOSITORY: 'CleanExpo/CARSI',
        RUN_URL: 'x',
        RETRY_SECONDS: '0',
      },
    });
    const lines = readFileSync(calls, 'utf8').trim().split('\n');
    return {
      status: result.status,
      checks: lines.filter((l) => l === 'check').length,
      did: lines.filter((l) => l !== 'check'),
    };
  }
  const own = { number: 8, login: bot, body: `text ${marker('key')}` };
  const ownUnreadable = { number: 9, login: bot, body: marker('key-unreadable') };
  const notOurs = [
    { number: 5, login: 'CleanExpo', body: marker('key') },
    { number: 6, login: bot, body: 'Key' },
    { number: 7, login: bot, body: marker('key'), pull_request: {} },
  ];

  it('opens one issue for a problem, and never a second', () => {
    expect(alert(1, notOurs)).toEqual({ status: 1, checks: 1, did: ['create Key'] });
    expect(alert(1, [...notOurs, own])).toEqual({ status: 1, checks: 1, did: [] });
  });

  it('closes only issues it opened itself when the check passes', () => {
    expect(alert(0, [...notOurs, own, ownUnreadable])).toEqual({
      status: 0,
      checks: 1,
      did: ['close 8', 'close 9'],
    });
    expect(alert(0, notOurs)).toEqual({ status: 0, checks: 1, did: [] });
  });

  it('neither opens nor closes anything when it cannot read every page of issues', () => {
    expect(alert(1, [], true)).toEqual({ status: 2, checks: 1, did: [] });
    expect(alert(0, [own], true)).toEqual({ status: 2, checks: 1, did: [] });
  });

  it('leaves a real problem open while a new merge is still on its way', () => {
    expect(alert(3, [own])).toEqual({ status: 0, checks: 1, did: [] });
  });

  it('tries three times, then says it cannot check, without touching the real problem', () => {
    expect(alert(2, [own])).toEqual({
      status: 2,
      checks: 3,
      did: ['create Release watch cannot check: Key'],
    });
    expect(alert(2, [own, ownUnreadable])).toEqual({ status: 2, checks: 3, did: [] });
  });
});
