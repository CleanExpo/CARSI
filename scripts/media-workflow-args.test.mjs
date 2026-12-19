// Guard test for scripts/media-workflow-args.sh (generate-course-media.yml "Build script
// arguments"). A slug or limit carrying a newline must be refused: a line-based check let
// "good-course\nphase=--persist=db" through and forged a second phase line in GITHUB_OUTPUT
// (independent review of b88e63d8, P1). Run: node --test scripts/media-workflow-args.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts', 'media-workflow-args.sh');

function run(env) {
  const out = join(mkdtempSync(join(tmpdir(), 'media-args-')), 'output');
  writeFileSync(out, '');
  const r = spawnSync('bash', [script], {
    env: { PATH: process.env.PATH, GITHUB_OUTPUT: out, ...env },
    encoding: 'utf8',
  });
  return { code: r.status, log: `${r.stdout}${r.stderr}`, output: readFileSync(out, 'utf8') };
}

test('valid slug and limit produce exactly one phase and one extra line', () => {
  const r = run({ INPUT_MODE: 'generate', INPUT_SLUG: 'mould-remediation-fundamentals', INPUT_LIMIT: '5' });
  assert.equal(r.code, 0, r.log);
  assert.equal(r.output, 'phase=--generate --yes --persist=seed\nextra= --slug=mould-remediation-fundamentals --limit=5\n');
});

test('blank slug and limit are allowed', () => {
  const r = run({ INPUT_MODE: 'dry-run', INPUT_SLUG: '', INPUT_LIMIT: '' });
  assert.equal(r.code, 0, r.log);
  assert.equal(r.output, 'phase=--generate --dry-run\nextra=\n');
});

for (const [name, env] of [
  ['multiline slug', { INPUT_SLUG: 'good-course\nphase=--generate --yes --persist=db' }],
  ['multiline limit', { INPUT_LIMIT: '12\nphase=--generate --yes --persist=db' }],
  ['carriage return in slug', { INPUT_SLUG: 'good-course\rx' }],
  ['shell metacharacters in slug', { INPUT_SLUG: 'a;touch /tmp/x' }],
  ['trailing newline in slug', { INPUT_SLUG: 'good-course\n' }],
  ['non-numeric limit', { INPUT_LIMIT: '5 --persist=db' }],
]) {
  test(`refuses ${name} and writes nothing`, () => {
    const r = run({ INPUT_MODE: 'generate', INPUT_SLUG: '', INPUT_LIMIT: '', ...env });
    assert.equal(r.code, 1, r.log);
    assert.equal(r.output, '');
    assert.match(r.log, /::error::/);
  });
}

test('unknown mode is refused', () => {
  const r = run({ INPUT_MODE: 'generate\nphase=x' });
  assert.equal(r.code, 1, r.log);
  assert.equal(r.output, '');
});

// Ordering guard (independent review round 2, P2): the CI refusal for real thumbnail
// generation must be the FIRST relevant failure. It used to sit after "Validate credentials",
// so a missing Cloudinary secret masked the DR4/Mini guidance. The refusal must come before
// every step that could fail for another reason.
test('the CI thumbnail refusal runs before dependency install and credential validation', () => {
  const yml = readFileSync(join(root, '.github', 'workflows', 'generate-course-media.yml'), 'utf8');
  const steps = [...yml.matchAll(/^\s+- (?:name: (.+)|uses: .+)$/gm)].map((m) => m[1] ?? '(uses)');
  const at = (name) => steps.indexOf(name);
  const refuse = at('Refuse real thumbnail generation in CI');
  assert.notEqual(refuse, -1, 'refusal step is missing');
  for (const later of ['Install dependencies', 'Validate credentials', 'Build script arguments']) {
    assert.notEqual(at(later), -1, `${later} step is missing`);
    assert.ok(refuse < at(later), `refusal must come before "${later}"`);
  }
  // It must still be gated to real thumbnail generation only.
  assert.match(yml, /name: Refuse real thumbnail generation in CI\n\s+if: \$\{\{ inputs\.mode == 'generate'/);
});

// Behaviour guard (discovery at 4fec1ada, P2): the tests above read only the step's name and
// its `if:` line, so changing the refusal's `exit 1` to `exit 0` left every test green while
// a real generate dispatch would pass the refusal. Run the step's own `run:` block the way
// GitHub runs it (bash -eo pipefail) and require a refusal: non-zero exit and the guidance.
function refusalRunBlock(yml) {
  const lines = yml.split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s+- name: Refuse real thumbnail generation in CI\s*$/.test(l));
  assert.notEqual(start, -1, 'refusal step is missing');
  const stepIndent = lines[start].indexOf('-');
  let i = start + 1;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() !== '' && l.search(/\S/) <= stepIndent) {
      assert.fail('refusal step has no `run: |` block');
    }
    if (/^\s+run: \|\s*$/.test(l)) break;
  }
  assert.ok(i < lines.length, 'refusal step has no `run: |` block');
  const runIndent = lines[i].search(/\S/);
  const body = [];
  for (i += 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() !== '' && l.search(/\S/) <= runIndent) break;
    body.push(l.trim() === '' ? '' : l.slice(runIndent + 2));
  }
  assert.ok(body.some((l) => l.trim() !== ''), 'refusal run block is empty');
  return body.join('\n');
}

test('the CI thumbnail refusal step actually refuses when run', () => {
  const yml = readFileSync(join(root, '.github', 'workflows', 'generate-course-media.yml'), 'utf8');
  const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', refusalRunBlock(yml)], {
    env: { PATH: process.env.PATH },
    encoding: 'utf8',
  });
  const log = `${r.stdout}${r.stderr}`;
  assert.notEqual(r.status, 0, `refusal step exited 0, so CI would go on to generate:\n${log}`);
  assert.match(log, /::error::.*DR4 or the Mini/);
});
