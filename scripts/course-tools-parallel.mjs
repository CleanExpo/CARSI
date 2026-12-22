#!/usr/bin/env node
/**
 * `npm run test:course-tools`, run as parallel shards (SPEED, 2026-12-20).
 *
 * The suite ran as one `node --test` over five files. node:test runs the top-level tests of a file
 * one after another, and four course-doctor tests alone take about 4 minutes, so the Course Tools
 * Tests job took 6 to 8 minutes in CI. The shards below run side by side and together run EVERY
 * test exactly once:
 *   - the two planted-fault tests each get a shard (--test-name-pattern; their subtests come with them);
 *   - the rest of course-doctor.test.mjs runs with the same two patterns skipped (--test-skip-pattern),
 *     so a renamed or new test can never fall between shards: anything a pattern does not match runs
 *     in the "rest" shard;
 *   - course-doctor.history.test.mjs and the three small files run as their own shards.
 * A name-pattern shard that runs zero tests fails the run (its pattern is stale), so no shard can pass
 * over nothing. Each shard's output is printed whole, in shard order, after all finish. Any failing
 * shard fails the run. The files come from the npm script and must match the shards exactly.
 * `npm run test:course-tools:serial` runs the old single command.
 */
import { spawn } from 'node:child_process';

const DOCTOR = 'scripts/course-doctor.test.mjs';
const PLANTED = [
  '^planted fault: every wrapped check has a plant',
  '^planted fault: the same fault in a sibling slug',
];

const SHARDS = [
  { name: 'doctor: planted fault in every check', args: ['--test-name-pattern', PLANTED[0], DOCTOR], mustRun: true },
  { name: 'doctor: planted fault in a sibling slug', args: ['--test-name-pattern', PLANTED[1], DOCTOR], mustRun: true },
  { name: 'doctor: everything else', args: [...PLANTED.flatMap((p) => ['--test-skip-pattern', p]), DOCTOR] },
  { name: 'doctor history', args: ['scripts/course-doctor.history.test.mjs'] },
  {
    name: 'lock, status, runbook',
    args: ['scripts/course-lock.test.mjs', 'scripts/course-status.test.mjs', 'scripts/course-runbook.test.mjs'],
  },
];

// The npm script lists the suite's files (the course-doctor parity test reads that list). Refuse to
// run unless the shards cover exactly those files, so a file added to the script cannot be skipped.
const listed = new Set(process.argv.slice(2));
const sharded = new Set(SHARDS.flatMap((s) => s.args.filter((a) => a.endsWith('.test.mjs'))));
const missing = [...listed].filter((f) => !sharded.has(f));
const extra = [...sharded].filter((f) => !listed.has(f));
if (listed.size === 0 || missing.length || extra.length) {
  console.error(`course-tools-parallel: shards do not match the listed files. missing: ${missing.join(', ') || 'none'}; not listed: ${extra.join(', ') || 'none'}`);
  process.exit(2);
}

function run(shard) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, ['--test', ...shard.args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code, signal) => resolve({ shard, code, signal, out, secs: Math.round((Date.now() - started) / 1000) }));
    child.on('error', (err) => resolve({ shard, code: 1, out: `could not start: ${err.message}\n`, secs: 0 }));
  });
}

const results = await Promise.all(SHARDS.map(run));
let failed = 0;
for (const r of results) {
  const tests = Number((r.out.match(/^# tests (\d+)/m) || [])[1] ?? 0);
  const stale = r.shard.mustRun && tests === 0;
  const ok = r.code === 0 && !stale;
  if (!ok) failed += 1;
  console.log(`\n===== ${ok ? 'PASS' : 'FAIL'} ${r.shard.name} (${tests} tests, ${r.secs}s) =====`);
  process.stdout.write(r.out);
  if (stale) console.log(`FAIL: this shard's name pattern matched no test; update PLANTED in ${process.argv[1]}`);
  if (r.signal) console.log(`FAIL: shard stopped by ${r.signal}`);
}
console.log(`\ncourse tools: ${results.length - failed} of ${results.length} shards passed`);
process.exit(failed ? 1 : 0);
