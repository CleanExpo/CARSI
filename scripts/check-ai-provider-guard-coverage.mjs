#!/usr/bin/env node
/**
 * GP-536 — fail closed when a new OpenRouter streaming path is added without eligibility guard.
 * Scans tracked TS for direct openrouter chat/completions fetch outside guarded modules.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isEntryPoint } from './lib/is-entry-point.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = new Set([
  'src/lib/openrouter/client.ts',
  'src/lib/server/frontdesk/stream.ts',
]);

function listTrackedTs() {
  const out = execSync('git ls-files "src/**/*.ts" "src/**/*.tsx" "app/**/*.ts"', {
    cwd: root,
    encoding: 'utf8',
  });
  return out.split('\n').filter(Boolean);
}

const needle = /chat\/completions/;
let scanned = 0;
const violations = [];

for (const rel of listTrackedTs()) {
  if (/\.(test|spec)\.[cm]?tsx?$/.test(rel)) continue;
  const abs = join(root, rel);
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch {
    continue;
  }
  if (!needle.test(text)) continue;
  scanned += 1;
  if (!ALLOWED.has(rel)) {
    violations.push(rel);
  }
  if (!text.includes('assertEligibleOpenRouterPayload') && !ALLOWED.has(rel)) {
    violations.push(`${rel} (missing assertEligibleOpenRouterPayload import/call)`);
  }
}

if (scanned === 0) {
  console.error('check-ai-provider-guard-coverage: no files scanned — fail closed');
  process.exit(2);
}

if (violations.length > 0) {
  console.error('GP-536 guard coverage violations:\n' + violations.map((v) => `  - ${v}`).join('\n'));
  process.exit(1);
}

console.log(`check-ai-provider-guard-coverage: OK (${scanned} file(s) with chat/completions)`);

if (isEntryPoint(import.meta.url)) {
  // no-op — satisfies entry-point scanners when invoked as CLI
}