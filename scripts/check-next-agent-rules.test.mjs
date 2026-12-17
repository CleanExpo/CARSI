#!/usr/bin/env node
/**
 * 1PCT-CARSI-NEXT-DEV-WRITES-AGENTS-MD: `next dev` (Next.js 16.3 and later) writes managed
 * blocks into ./AGENTS.md by default. In CARSI that file is tracked, so the first `next dev`
 * run (a visual check, a smoke run) leaves the tree dirty, and `pr_release_gate.py issue`
 * refuses a dirty worktree. Observed 21/11/2026 on GP-734 and again on 17/12/2026, when a dev
 * run added the "agent-upgrade" block to the tracked file.
 *
 * Two Next options write that file, and both are on by default:
 *   - `agentRules`               (managed "nextjs-agent-rules" block)
 *   - `experimental.agentUpgrade` (managed "nextjs-agent-upgrade" block, default 'security')
 * `experimental.agentFeedback` is off by default; it is asserted off here so a future
 * Next default change, or someone enabling it, cannot switch it on unnoticed.
 *
 * Disabling the options is not enough on its own: with `agentRules: false`, `next dev`
 * REMOVES an existing managed block from AGENTS.md, which dirties the tree the same way. So
 * the committed AGENTS.md must hold none of the managed blocks either.
 *
 * Source of truth for the option names: node_modules/next/dist/docs/app/api-reference/
 * config/next-config-js/agentRules.md and agentUpgrade.md (Next 16.5.1).
 *
 * The config is read the way `next dev` reads it (Next's own loadConfig), never by matching
 * text in next.config.ts, so a conditional, a spread or a rename cannot fool the check.
 * Each failure mode is planted in a throwaway fixture below, so a pass on the real repo cannot
 * come from a check that is unable to fail.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(REPO, 'package.json'));
const loadConfig = require('next/dist/server/config.js').default;
const { PHASE_DEVELOPMENT_SERVER } = require('next/constants.js');

const MANAGED_BLOCK = /<!--\s*BEGIN:nextjs-[a-z-]+\s*-->/;

/** Every problem that would let `next dev` write to, or strip from, the project's AGENTS.md. */
async function agentFileProblems(dir) {
  const problems = [];
  const config = await loadConfig(PHASE_DEVELOPMENT_SERVER, dir);

  // `agentRules` has no default in the loaded config: undefined means enabled.
  if (config.agentRules !== false) {
    problems.push(`agentRules is ${String(config.agentRules)}; next dev writes the managed agent-rules block. Set \`agentRules: false\`.`);
  }
  if (config.experimental?.agentUpgrade !== false) {
    problems.push(`experimental.agentUpgrade is ${String(config.experimental?.agentUpgrade)}; next dev writes the managed upgrade block. Set \`experimental.agentUpgrade: false\`.`);
  }
  if (config.experimental?.agentFeedback !== false) {
    problems.push(`experimental.agentFeedback is ${String(config.experimental?.agentFeedback)}; set \`experimental.agentFeedback: false\` explicitly.`);
  }

  const agentsPath = join(dir, 'AGENTS.md');
  if (existsSync(agentsPath)) {
    const hit = readFileSync(agentsPath, 'utf8').match(MANAGED_BLOCK);
    if (hit) {
      problems.push(`AGENTS.md carries a Next managed block (${hit[0]}); with the options off, next dev deletes it and dirties the tree. Remove the block.`);
    }
  }
  return problems;
}

function fixture({ config, agents }) {
  const dir = mkdtempSync(join(tmpdir(), 'next-agent-rules-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture', private: true }));
  writeFileSync(join(dir, 'next.config.mjs'), `export default ${JSON.stringify(config)};\n`);
  if (agents !== undefined) writeFileSync(join(dir, 'AGENTS.md'), agents);
  return dir;
}

async function withFixture(spec, fn) {
  const dir = fixture(spec);
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const OFF = { agentRules: false, experimental: { agentUpgrade: false, agentFeedback: false } };

test('real repo: next dev has nothing to write to AGENTS.md and nothing to strip from it', async () => {
  assert.deepEqual(await agentFileProblems(REPO), []);
});

test('control: a config with every option off and a clean AGENTS.md has no problems', async () => {
  await withFixture({ config: OFF, agents: '# rules\n' }, async (dir) => {
    assert.deepEqual(await agentFileProblems(dir), []);
  });
});

test('control: the Next defaults (no options set) are reported: rules and upgrade on, feedback off', async () => {
  await withFixture({ config: {}, agents: '# rules\n' }, async (dir) => {
    const problems = await agentFileProblems(dir);
    assert.equal(problems.length, 2, problems.join('\n'));
  });
});

test('control: agentRules left on is reported', async () => {
  await withFixture({ config: { ...OFF, agentRules: true } }, async (dir) => {
    const problems = await agentFileProblems(dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /agentRules/);
  });
});

test('control: agentFeedback switched on is reported', async () => {
  await withFixture({ config: { ...OFF, experimental: { agentUpgrade: false, agentFeedback: true } } }, async (dir) => {
    const problems = await agentFileProblems(dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /agentFeedback/);
  });
});

test('control: agentUpgrade left on is reported', async () => {
  await withFixture({ config: { ...OFF, experimental: { agentUpgrade: 'security', agentFeedback: false } } }, async (dir) => {
    const problems = await agentFileProblems(dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /agentUpgrade/);
  });
});

test('control: a managed block committed in AGENTS.md is reported even with the options off', async () => {
  const agents = '# rules\n\n<!-- BEGIN:nextjs-agent-rules -->\nx\n<!-- END:nextjs-agent-rules -->\n';
  await withFixture({ config: OFF, agents }, async (dir) => {
    const problems = await agentFileProblems(dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /managed block/);
  });
});
