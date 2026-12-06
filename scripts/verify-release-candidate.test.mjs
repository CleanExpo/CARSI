#!/usr/bin/env node
/**
 * Non-vacuity: release candidate verifier is wired in package.json and documents UNI-3476.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
assert.equal(
  pkg.scripts['verify:release-candidate'],
  'node scripts/verify-release-candidate.mjs',
  'verify:release-candidate npm script'
);

const script = readFileSync(join(root, 'scripts/verify-release-candidate.mjs'), 'utf8');
assert.match(script, /release_ready: false/, 'must not auto-mark release ready');
assert.match(script, /verify:product-excellence/, 'chains product excellence smoke');
assert.match(script, /UNI-3476|uni3476/i, 'traceability reference');

const runbook = readFileSync(join(root, 'docs/runbooks/release-verification.md'), 'utf8');
assert.match(runbook, /UNI-3476/, 'runbook links UNI-3476');
assert.match(runbook, /release_ready/, 'runbook defines release gate');

console.log('✓ verify-release-candidate wiring tests passed');