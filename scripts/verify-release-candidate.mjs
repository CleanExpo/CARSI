#!/usr/bin/env node
/**
 * PX-P1-04 — Pre-deploy automated release candidate verification (engineering evidence only).
 * Does NOT deploy, purchase, or mutate production data.
 *
 * A release is NOT verified when only this script passes — complete the manual checklist
 * in docs/runbooks/release-verification.md and file a record from docs/templates/release-verification-record.md.
 *
 * Usage:
 *   npm run verify:release-candidate
 *   npm run verify:release-candidate -- --skip-build
 *   npm run verify:release-candidate -- --skip-lint
 *   VERIFY_RECORD_PATH=./release-candidate.json npm run verify:release-candidate
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const argv = new Set(process.argv.slice(2));
const skipBuild = argv.has('--skip-build');
const skipLint = argv.has('--skip-lint');

function git(cmd) {
  const r = spawnSync('git', cmd, { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return (r.stdout ?? '').trim() || null;
}

function runStep(label, cmd, args, extraEnv = {}) {
  process.stdout.write(`→ ${label}…\n`);
  const started = Date.now();
  const r = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  const ms = Date.now() - started;
  const ok = r.status === 0;
  return { label, ok, exitCode: r.status ?? 1, durationMs: ms };
}

const meta = {
  recorded_at: new Date().toISOString(),
  git_sha: git(['rev-parse', 'HEAD']),
  git_branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
  git_dirty: Boolean(git(['status', '--porcelain'])),
  uni3476: 'docs/product/UNI-3476-delivery-traceability.md',
  manual_checklist: 'docs/runbooks/release-verification.md#manual-staging-checklist',
  note: 'Automated pre-deploy only. Manual staging + post-deploy checks required for release_ready.',
};

const automatedSteps = [
  {
    label: 'type-check',
    cmd: 'npm',
    args: ['run', 'type-check'],
  },
  ...(skipLint
    ? []
    : [
        {
          label: 'eslint',
          cmd: 'npm',
          args: ['run', 'lint'],
        },
      ]),
  {
    label: 'product-excellence-smoke',
    cmd: 'npm',
    args: ['run', 'verify:product-excellence'],
  },
  {
    label: 'payment-guards (buy-path + courses money-path self-tests)',
    cmd: 'npm',
    args: ['run', 'test:live-buy-path'],
  },
  {
    label: 'auth + contextual-nav regression slice',
    cmd: 'npx',
    args: [
      'vitest',
      'run',
      '--config',
      'config/vitest.config.ts',
      'src/lib/server/auth-login-route.test.ts',
      'src/lib/server/auth-verify-email-route.test.ts',
      'src/lib/lms/confirm-free-enrolment.test.ts',
      'src/lib/server/stripe-webhook-unsigned.test.ts',
      'src/lib/server/stripe-webhook-idempotency.test.ts',
      'src/lib/learner-contextual-nav.test.ts',
    ],
  },
  ...(skipBuild
    ? []
    : [
        {
          label: 'production-build',
          cmd: 'npm',
          args: ['run', 'build'],
        },
      ]),
];

process.stdout.write('\nCARSI release candidate — automated pre-deploy verification\n');
process.stdout.write(`SHA: ${meta.git_sha ?? 'unknown'}  branch: ${meta.git_branch ?? 'unknown'}`);
if (meta.git_dirty) process.stdout.write('  (working tree dirty)');
process.stdout.write('\n\n');

const results = [];
let failed = 0;
for (const step of automatedSteps) {
  const r = runStep(step.label, step.cmd, step.args);
  results.push(r);
  if (!r.ok) failed += 1;
}

const record = {
  ...meta,
  scope: 'pre_deploy_automated',
  environment_url: process.env.VERIFY_ENVIRONMENT_URL?.trim() || null,
  test_roles: (process.env.VERIFY_TEST_ROLES ?? 'not_recorded').split(',').map((s) => s.trim()),
  automated: Object.fromEntries(results.map((r) => [r.label, r.ok ? 'pass' : 'fail'])),
  release_ready: false,
  failures: results.filter((r) => !r.ok).map((r) => r.label),
};

const recordPath = process.env.VERIFY_RECORD_PATH?.trim();
if (recordPath) {
  writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  process.stdout.write(`\nWrote record: ${recordPath}\n`);
}

process.stdout.write('\n--- Summary ---\n');
for (const r of results) {
  process.stdout.write(`${r.ok ? 'PASS' : 'FAIL'}  ${r.label} (${r.durationMs}ms)\n`);
}

if (failed > 0) {
  process.stderr.write(
    `\n${failed} automated step(s) failed. Release candidate is NOT ready.\nSee docs/runbooks/release-verification.md\n`
  );
  process.exit(1);
}

process.stdout.write(
  '\nPASS: automated pre-deploy checks passed.\n' +
    'NEXT: Complete manual staging checklist + post-deploy read-only probes; file evidence template.\n' +
    '      release_ready remains false until Phill approves manual record.\n'
);
process.exit(0);