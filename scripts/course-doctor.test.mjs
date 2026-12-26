// Tests for scripts/course-doctor.mjs (Course Build v2, AC-1 to AC-3).
// Run: node --test scripts/course-doctor.test.mjs
// The fitting spellings below are written out literally on purpose: the test must not import the
// matcher's own list, or a shared mistake would pass both sides.
import './fixtures/course-doctor/spaced-tmp.mjs';
import { doctorTestEnv } from './fixtures/course-doctor/storage.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as doctor from './course-doctor.mjs';
import { shArg, nodeRequireOption } from './lib/shell-quote.mjs';
import { makeRepo as makeCourseRepo } from './fixtures/course-status/make-repo.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
// COURSE_DOCTOR_UNDER_TEST points the CLI tests at another copy of the doctor: how a test is watched red against an earlier version.
const DOCTOR = process.env.COURSE_DOCTOR_UNDER_TEST ? path.resolve(process.env.COURSE_DOCTOR_UNDER_TEST) : path.join(HERE, 'course-doctor.mjs');
const CI_YML = path.join(REPO, '.github/workflows/ci.yml');
// The doctor's code is course-doctor.mjs plus what it imports: a copy without its helper cannot load.
const DOCTOR_CODE = ['course-doctor.mjs', path.join('lib', 'shell-quote.mjs'), path.join('lib', 'is-entry-point.mjs')];
function installDoctor(root) {
  for (const rel of DOCTOR_CODE) {
    fs.mkdirSync(path.dirname(path.join(root, 'scripts', rel)), { recursive: true });
    fs.copyFileSync(path.join(HERE, rel), path.join(root, 'scripts', rel));
  }
}
const EXCLUSIONS = JSON.parse(fs.readFileSync(path.join(HERE, 'course-doctor.exclusions.json'), 'utf8'));

// A real draft course that is green on every check today (it is on the CI quiz-balance list).
const GOOD = 'psychrometry-building-science-for-drying';
// A different real draft course folder, used as "the sibling".
const SIBLING = 'water-damage-restoration-fundamentals';

const SPELLINGS = [
  'power point',
  'power-point',
  'powerpoint',
  'GPO',
  'socket',
  'outlet',
  'power board',
  'powerboard',
  'plug',
  'extension lead',
  'power strip',
];

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
}

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true, maxRetries: 3 });
}

// ---------------------------------------------------------------- image-prompt rule (AC-3)

test('image-prompt: every literal fitting spelling fails an affirmative prompt', () => {
  for (const s of SPELLINGS) {
    for (const form of [s, s.toUpperCase(), `${s}s`]) {
      const text = JSON.stringify({
        items: [{ id: 'a', prompt: `A quiet hallway in Perth with a ${form} on the wall.`, alt: 'x' }],
      });
      const r = doctor.checkImagePromptsText(text);
      assert.equal(r.problems.length, 1, `"${form}" should fail`);
      assert.equal(r.problems[0].id, 'a');
    }
  }
});

test('image-prompt: negated mentions pass, including the two real GP-809 forms', () => {
  const negated = [
    'Plain wall, no visible mains plugs or outlets.',
    'A small gateway box sits nearby. No visible mains plugs, power boards, outlets or cables.',
    'A lounge room shot without power points or sockets in frame.',
    'No text, no logos, no power strips.',
    'Never show an extension lead.',
  ];
  for (const p of negated) {
    const r = doctor.checkImagePromptsText(JSON.stringify({ items: [{ id: 'n', prompt: p }] }));
    assert.deepEqual(r.problems, [], `negated prompt should pass: ${p}`);
  }
});

test('image-prompt: a negator earlier in the sentence does not hide a later affirmative request', () => {
  const sneaky = [
    'No text, no logos, with a power point on the wall.',
    'No logos. A technician beside a power board.',
    'Without people, and an extension lead across the floor.',
    'No watermarks, a socket glowing behind the logger.',
  ];
  for (const p of sneaky) {
    const r = doctor.checkImagePromptsText(JSON.stringify({ items: [{ id: 's', prompt: p }] }));
    assert.equal(r.problems.length, 1, `should fail: ${p}`);
  }
});

test('image-prompt: edit and provenance fields are not scanned, only the prompt', () => {
  const text = JSON.stringify({
    items: [
      {
        id: 'e',
        prompt: 'A logger on a shelf. Plain wall.',
        edit: 'Removed every power point, power board, plug and mains cable; scene otherwise unchanged.',
        provenance: 'first draft had an outlet',
      },
    ],
  });
  assert.deepEqual(doctor.checkImagePromptsText(text).problems, []);
});

test('image-prompt: a dated fittingsCheck with a result clears the item, a malformed one does not', () => {
  const base = { id: 'f', prompt: 'A logger plugged into a wall-mounted power point.' };
  const ok = JSON.stringify({ items: [{ ...base, fittingsCheck: { date: '2026-12-05', result: 'pass' } }] });
  assert.deepEqual(doctor.checkImagePromptsText(ok).problems, []);
  for (const bad of [{}, { date: '2026-12-05' }, { result: 'pass' }, { date: 'yesterday', result: 'pass' }, 'pass', null]) {
    const r = doctor.checkImagePromptsText(JSON.stringify({ items: [{ ...base, fittingsCheck: bad }] }));
    assert.equal(r.problems.length, 1, `fittingsCheck ${JSON.stringify(bad)} must not clear the item`);
  }
});

test('image-prompt: problems carry the prompt line number of the item', () => {
  const lines = [
    '{',
    '  "items": [',
    '    {',
    '      "id": "one",',
    '      "prompt": "Clean scene, no plugs."',
    '    },',
    '    {',
    '      "id": "two",',
    '      "prompt": "A logger beside a power point."',
    '    }',
    '  ]',
    '}',
  ];
  const r = doctor.checkImagePromptsText(lines.join('\n'));
  assert.equal(r.problems.length, 1);
  assert.equal(r.problems[0].id, 'two');
  assert.equal(r.problems[0].line, 9);
});

test('image-prompt: unreadable JSON and a missing items list are failures, not passes', () => {
  assert.ok(doctor.checkImagePromptsText('{ not json').error);
  assert.ok(doctor.checkImagePromptsText(JSON.stringify({ version: 1 })).error);
  assert.ok(doctor.checkImagePromptsText(JSON.stringify({ items: [{ id: 'x' }] })).problems.length === 1);
});

// ---------------------------------------------------------------- ci.yml parsing and parity (AC-2)

test('parity: parseCiRunSteps reads block scalars, continuations and skips jobs without a checkout', () => {
  const yml = [
    'jobs:',
    '  a:',
    '    steps:',
    '      - name: Checkout',
    '        uses: actions/checkout@abc',
    '      - name: One',
    '        run: npm run one',
    '      - name: Two',
    '        run: |',
    '          echo a',
    '          echo b \\',
    '            c',
    '      - uses: actions/upload-artifact@x',
    '        with:',
    '          name: run',
    '  b:',
    '    steps:',
    '      - run: npm run not-checked-out',
  ].join('\n');
  const steps = doctor.parseCiRunSteps(yml);
  assert.deepEqual(
    steps.map((s) => [s.job, s.command]),
    [
      ['a', 'npm run one'],
      ['a', 'echo a echo b c'],
    ]
  );
});

test('parity: the real ci.yml yields every run step, including lint and type-check', () => {
  const steps = doctor.parseCiRunSteps(fs.readFileSync(CI_YML, 'utf8'));
  const cmds = steps.map((s) => s.command);
  assert.ok(steps.length >= 85, `expected about 95 steps, got ${steps.length}`);
  for (const must of ['npm run lint', 'npm run type-check', 'node scripts/check-secrets.mjs --all', 'npm run check:au-english']) {
    assert.ok(cmds.includes(must), `missing ${must}`);
  }
  assert.ok(new Set(steps.map((s) => s.job)).size >= 6);
});

test('parity: every ci.yml run step is run by doctor or excluded with a valid reason class', () => {
  const steps = doctor.parseCiRunSteps(fs.readFileSync(CI_YML, 'utf8'));
  const plan = doctor.planChecks(steps, EXCLUSIONS);
  const covered = new Set([...plan.run.map((c) => c.command), ...plan.excluded.map((c) => c.command)]);
  for (const s of steps) assert.ok(covered.has(s.command), `step is neither run nor excluded: ${s.command}`);
  assert.deepEqual(plan.staleExclusions, [], 'an exclusion names a command that is no longer in ci.yml');
  assert.deepEqual(plan.staleOverrides, [], 'an override names a script that is no longer in ci.yml');
  assert.deepEqual(doctor.validateConfig(EXCLUSIONS), []); // one owner for the class rules
  for (const e of EXCLUSIONS.exclusions) assert.ok(typeof e.reason === 'string' && e.reason.length >= 15, `reason too short for ${e.command}`);
  assert.ok(plan.run.length >= 10, 'doctor must run a real set of checks');
});

test('parity: a step added to ci.yml with no exclusion is run, so a missing script is a FAIL (red once)', () => {
  const dir = tmp('doctor-parity');
  try {
    const copy = path.join(dir, 'ci.yml');
    const yml = fs.readFileSync(CI_YML, 'utf8');
    const marker = '      - name: Lint\n        run: npm run lint\n';
    assert.ok(yml.includes(marker), 'ci.yml lint step not found; update this test');
    fs.writeFileSync(copy, yml.replace(marker, `${marker}\n      - name: Fake\n        run: npm run check:zz-fake\n`));
    const steps = doctor.parseCiRunSteps(fs.readFileSync(copy, 'utf8'));
    const plan = doctor.planChecks(steps, EXCLUSIONS);
    assert.ok(plan.run.some((c) => c.command === 'npm run check:zz-fake'), 'unlisted step must land in the run set');
    const r = runDoctor([GOOD, '--ci-yml', copy, '--only', 'check:zz-fake', '--receipt-dir', path.join(dir, 'r')]);
    assert.notEqual(r.status, 0);
    assert.match(r.out, /check:zz-fake FAIL/);
  } finally {
    rmrf(dir);
  }
});

test('parity: exit 0 needs a PASS; a plan that runs nothing cannot pass', () => {
  assert.equal(doctor.summarise([{ name: 'a', status: 'EXCLUDED' }]).result, 'FAIL');
  assert.equal(doctor.summarise([{ name: 'a', status: 'SKIP' }]).result, 'FAIL');
  // A SKIP is a check that did not run: it fails a full run. N/A (the check does not apply, with a reason) does not.
  assert.equal(doctor.summarise([{ name: 'a', status: 'PASS', ci: true }, { name: 'b', status: 'SKIP' }]).result, 'FAIL');
  assert.equal(doctor.summarise([{ name: 'a', status: 'PASS', ci: true }, { name: 'b', status: 'N/A' }]).result, 'PASS');
  assert.equal(doctor.summarise([{ name: 'b', status: 'N/A' }], { partial: true }).result, 'FAIL');
  assert.equal(doctor.summarise([{ name: 'a', status: 'PASS', ci: true }, { name: 'b', status: 'FAIL' }]).result, 'FAIL');
});

test('parity: a command that exits 2 or crashes maps to FAIL, never SKIP', () => {
  assert.equal(doctor.statusFromExit(0), 'PASS');
  for (const code of [1, 2, 3, 127, null, undefined]) assert.equal(doctor.statusFromExit(code), 'FAIL');
});

test('parity: course tree hash is stable, order-free and changes with any byte or path', () => {
  const dir = tmp('doctor-hash');
  try {
    const mk = (rel, body) => {
      const f = path.join(dir, 'data/courses/s', rel);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, body);
    };
    mk('b.txt', 'two');
    mk('a/c.txt', 'one');
    spawnSync('git', ['init', '-q', dir]);
    const h1 = doctor.courseTreeHash(dir, 's');
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.equal(doctor.courseTreeHash(dir, 's'), h1);
    mk('b.txt', 'twO');
    const h2 = doctor.courseTreeHash(dir, 's');
    assert.notEqual(h2, h1);
    fs.renameSync(path.join(dir, 'data/courses/s/a/c.txt'), path.join(dir, 'data/courses/s/a/d.txt'));
    assert.notEqual(doctor.courseTreeHash(dir, 's'), h2);
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- CLI harness

function runDoctorAsync(args, env = {}) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(process.execPath, [DOCTOR, ...args], { cwd: REPO, env: doctorTestEnv(env) });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

function runDoctor(args, env = {}) {
  const r = spawnSync(process.execPath, [DOCTOR, ...args], {
    cwd: REPO,
    encoding: 'utf8',
    env: doctorTestEnv(env),
    timeout: 900000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

// ---------------------------------------------------------------- planted faults (AC-1)

const D = (slug, rel) => `data/courses/${slug}/${rel}`;
// Synthetic token in the shape the scanner detects, built at run time so this file never holds one.
const AKIA = ['AKIA', 'ZQ4WJ7KD2PLM9XVB'].join('');

const BAD_QUIZ = {
  courseSlug: GOOD,
  quizzes: [
    {
      title: 'Planted quiz',
      questions: [0, 1, 2, 3].map((n) => ({
        id: `q${n}`,
        question: `Question ${n}?`,
        options: ['Short', 'A much longer option that gives the answer away by its shape alone', 'Mid one', 'Last'],
        correctIndex: 1,
      })),
    },
  ],
};

// Each entry: files to plant (given the slug), the check that must go red, and the planted path
// that must appear in the doctor output.
const REAL_ROW = JSON.parse(fs.readFileSync(path.join(REPO, 'data/courses', GOOD, 'v1-draft/evidence/evidence-ledger.jsonl'), 'utf8').split('\n')[0]);
const realBaseline = () => JSON.parse(fs.readFileSync(path.join(HERE, 'course-visuals-baseline.json'), 'utf8'));
const withBaselineEntry = (e) => JSON.stringify({ ...realBaseline(), gaps: [...realBaseline().gaps, e] });

const PLANTS = {
  'check:iicrc-terminology': (s) => ({ files: { [D(s, 'v1-draft/zz-plant.md')]: 'Get IICRC certified fast with CARSI\n' }, path: D(s, 'v1-draft/zz-plant.md') }),
  'check:au-english': (s) => ({ files: { [D(s, 'v1-draft/zz-plant.md')]: 'The colour is fine but the mold, fiber and center are not.\n' }, path: D(s, 'v1-draft/zz-plant.md') }),
  'check:quiz-balance': (s) => ({ files: { [D(s, `v1-draft/${GOOD}-quiz.json`)]: JSON.stringify({ ...BAD_QUIZ, courseSlug: s }) }, path: D(s, `v1-draft/${GOOD}-quiz.json`) }),
  'check:iicrc-compliance': (s) => ({ files: { [`public/courses/${s}/zz-plant.html`]: '<p>This course awards 4 IICRC CECs.</p>\n' }, path: `public/courses/${s}/zz-plant.html` }),
  'check:iicrc-scope': (s) => ({ files: { [D(s, 'v1-draft/zz-plant.md')]: 'This follows the IICRC S500 standard.\n' }, path: D(s, 'v1-draft/zz-plant.md') }),
  'check:standards-claims': (s) => ({ files: { [D(s, 'v1-draft/zz-plant.md')]: "Search the IICRC S520 for the word 'hydroxyl' - it isn't there.\n" }, path: D(s, 'v1-draft/zz-plant.md') }),
  'check:evidence-ledgers': (s) => ({ files: { [D(s, 'v1-draft/evidence/evidence-ledger.jsonl')]: 'this is not json\n' }, path: D(s, 'v1-draft/evidence/evidence-ledger.jsonl') }),
  'check:evidence-ledger': (s) => ({ files: { [D(s, 'v1-draft/evidence/evidence-ledger.jsonl')]: 'this is not json\n' }, path: D(s, 'v1-draft/evidence/evidence-ledger.jsonl') }),
  'check:ledger-quotes': (s) => ({ files: { [D(s, 'v1-draft/evidence/zz-plant/evidence-ledger.jsonl')]: `${JSON.stringify({ ...REAL_ROW, id: 'ZZ-001', quote: '' })}\n` }, path: D(s, 'v1-draft/evidence/zz-plant/evidence-ledger.jsonl') }),
  'check:course-visuals': (s) => ({ files: { 'scripts/course-visuals-baseline.json': withBaselineEntry({ slug: s, lessonId: 'zz-stale', lessonTitle: 'Stale entry', missing: 'image' }) }, path: 'zz-stale' }),
  lint: (s) => ({ files: { [D(s, 'zz-plant.ts')]: 'const unused = 1;\nexport const x: any = 2;\n' }, path: D(s, 'zz-plant.ts') }),
  'type-check': (s) => ({ files: { [D(s, 'zz-plant.ts')]: 'export const n: number = "text";\n' }, path: D(s, 'zz-plant.ts') }),
  'node scripts/check-secrets.mjs --all': (s) => ({ files: { [D(s, 'v1-draft/zz-plant.txt')]: `key=${AKIA}\n` }, path: D(s, 'v1-draft/zz-plant.txt') }),
  'check:course-diagrams': (s) => ({ files: { [`public/courses/${s}/diagrams/zz-plant.svg`]: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 100" width="800"><text x="790" y="50">This label runs far past the right edge of the picture</text></svg>\n' }, path: `public/courses/${s}/diagrams/zz-plant.svg` }),
  // A lesson id that is not a UUID in the draft catalogue: the unit test over every catalogue must fail naming the file.
  'test:unit': (s) => {
    const cat = JSON.parse(fs.readFileSync(path.join(REPO, D(GOOD, 'v1-draft/courses-catalog.json')), 'utf8'));
    cat.courses[0].modules[0].lessons[0].id = 'not-a-uuid';
    return { files: { [D(s, 'v1-draft/courses-catalog.json')]: JSON.stringify(cat) }, path: D(s, 'v1-draft/courses-catalog.json') };
  },
  // A must-appear rule for the target whose file lacks the term: the check must fail naming the file.
  'check:course-must-appear': (s) => ({
    files: {
      'data/course-must-appear.json': JSON.stringify({ rules: [{ course: s, lesson: 'zz', file: D(s, 'v1-draft/zz-plant.md'), terms: ['zz-required-term'] }] }),
      [D(s, 'v1-draft/zz-plant.md')]: 'This sheet lacks the required term.\n',
    },
    path: D(s, 'v1-draft/zz-plant.md'),
  }),
  'check:life-safety': (s) => ({ files: { [`public/courses/${s}/zz-plant.md`]: 'Isolate the affected circuit at the board and confirm it is dead.\n' }, path: `public/courses/${s}/zz-plant.md` }),
  'check:draft-content': () => ({ files: { 'data/courses/zz-empty-course/readme.txt': 'a course with no draft lessons\n' }, path: null, slug: 'zz-empty-course' }),
};
// Plants that are not placed under the target slug, so a sibling control does not apply.
const NO_SIBLING = new Set(['check:course-visuals', 'check:draft-content']);

function writeOverlay(files) {
  const dir = tmp('doctor-overlay');
  for (const [rel, body] of Object.entries(files)) {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
  }
  return dir;
}

const norm = (s) => s.replace(/\\/g, '/');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('planted fault: every wrapped check has a plant, and each plant turns that check red naming the planted path', { concurrency: 4 }, async (t) => {
  const plan = doctor.planChecks(doctor.parseCiRunSteps(fs.readFileSync(CI_YML, 'utf8')), EXCLUSIONS);
  const wrapped = plan.run.map((c) => c.name);
  for (const name of wrapped) assert.ok(PLANTS[name], `check ${name} is run by doctor but has no planted-fault entry in this test`);
  for (const name of Object.keys(PLANTS)) assert.ok(wrapped.includes(name), `plant for ${name} but doctor does not run it`);
  await Promise.all(Object.keys(PLANTS).map((check) => t.test(`${check} goes red on its planted fault`, async () => {
      const p = PLANTS[check](GOOD);
      const overlay = writeOverlay(p.files);
      const rc = tmp('doctor-rc');
      try {
        const red = await runDoctorAsync([p.slug || GOOD, '--only', check, '--overlay', overlay, '--receipt-dir', rc]);
        assert.notEqual(red.status, 0, red.out.slice(-1500));
        assert.match(norm(red.out), new RegExp(`${esc(check)} FAIL`), red.out.slice(-1500));
        if (p.path) assert.ok(norm(red.out).includes(p.path), `output must name ${p.path}\n${red.out.slice(-1500)}`);
      } finally {
        rmrf(overlay);
        rmrf(rc);
      }
    })));
});

test('planted fault: the same fault in a sibling slug leaves the target green', { concurrency: 4 }, async (t) => {
  await Promise.all(Object.keys(PLANTS).filter((c) => !NO_SIBLING.has(c)).map((check) => t.test(`${check} ignores the fault planted in ${SIBLING}`, async () => {
      const p = PLANTS[check](SIBLING);
      const overlay = writeOverlay(p.files);
      const rc = tmp('doctor-rc');
      try {
        const r = await runDoctorAsync([GOOD, '--only', check, '--overlay', overlay, '--receipt-dir', rc]);
        assert.equal(r.status, 0, r.out.slice(-1500));
        assert.match(r.out, new RegExp(`${esc(check)} PASS`));
      } finally {
        rmrf(overlay);
        rmrf(rc);
      }
    })));
});

test('planted fault: a baseline entry for another slug is dropped by the sandbox', () => {
  const overlay = writeOverlay({ 'scripts/course-visuals-baseline.json': withBaselineEntry({ slug: SIBLING, lessonId: 'zz-stale', lessonTitle: 'Stale', missing: 'image' }) });
  const rc = tmp('doctor-rc');
  try {
    const r = runDoctor([GOOD, '--only', 'check:course-visuals', '--overlay', overlay, '--receipt-dir', rc]);
    assert.equal(r.status, 0, r.out.slice(-1500));
  } finally {
    rmrf(overlay);
    rmrf(rc);
  }
});

test('planted fault: an exit 2 from a wrapped check is a FAIL (quiz-balance enforced on a slug with no quiz)', () => {
  const overlay = writeOverlay({ 'data/courses/zz-noquiz/readme.txt': 'no quiz here\n' });
  const rc = tmp('doctor-rc');
  try {
    const r = runDoctor(['zz-noquiz', '--only', 'check:quiz-balance', '--overlay', overlay, '--receipt-dir', rc]);
    assert.notEqual(r.status, 0);
    assert.match(r.out, /check:quiz-balance FAIL/);
  } finally {
    rmrf(overlay);
    rmrf(rc);
  }
});

test('planted fault: an unknown slug is a usage error and a run that executed no check cannot exit 0', () => {
  assert.equal(runDoctor(['no-such-course-zz']).status, 2);
  const r2 = runDoctor([GOOD, '--only', 'check:zz-not-a-check', '--receipt-dir', tmp('doctor-rc')]);
  assert.notEqual(r2.status, 0);
});

// ---------------------------------------------------------------- image-prompt through the CLI

test('image-prompt: doctor names the file, line and item, and is N/A (with the reason) only when the file is absent', () => {
  const file = D(GOOD, 'images.prompts.json');
  const bad = JSON.stringify({ version: 1, items: [{ id: 'cover', prompt: 'A logger beside an Australian 3-pin power point.' }] }, null, 2);
  const overlay = writeOverlay({ [file]: bad });
  const rc = tmp('doctor-rc');
  try {
    const r = runDoctor([GOOD, '--only', 'image-prompt', '--overlay', overlay, '--receipt-dir', rc]);
    assert.notEqual(r.status, 0);
    assert.match(r.out, /image-prompt FAIL/);
    assert.ok(norm(r.out).includes(`${file}:6`), r.out);
    assert.ok(r.out.includes('"cover"'));
    const skip = runDoctor([GOOD, '--only', 'image-prompt', '--receipt-dir', rc]);
    assert.match(skip.out, /image-prompt N\/A/);
    assert.match(skip.out, /no images\.prompts\.json/);
    assert.doesNotMatch(skip.out, /image-prompt SKIP/);
    assert.notEqual(skip.status, 0, 'a run where nothing applies must exit non-zero');
  } finally {
    rmrf(overlay);
    rmrf(rc);
  }
});

// ---------------------------------------------------------------- environment pre-step

test('planted fault: environment FAILs for a running npm ci in this worktree and for an unmounted Storage Unit', () => {
  const dir = tmp('doctor-env');
  try {
    const ps = path.join(dir, 'ps.txt');
    fs.writeFileSync(ps, `node C:/x/npm-cli.js ci --ignore-scripts ${REPO.replace(/\\/g, '/')}\n`);
    const r = runDoctor([GOOD, '--only', 'environment', '--receipt-dir', dir], { COURSE_DOCTOR_PROCESS_LIST: ps });
    assert.notEqual(r.status, 0);
    assert.match(r.out, /environment FAIL/);
    assert.match(r.out, /npm ci is running/);
    const ps2 = path.join(dir, 'ps2.txt');
    fs.writeFileSync(ps2, 'node something else\n');
    const bad = path.join(dir, 'diskutil-bad.mjs');
    fs.writeFileSync(bad, 'process.exit(1);\n');
    const good = path.join(dir, 'diskutil-good.mjs');
    fs.writeFileSync(good, 'console.log("   Mounted:                   Yes");\n');
    const volumes = path.join(dir, 'Volumes');
    fs.mkdirSync(volumes);
    const env = { COURSE_DOCTOR_PROCESS_LIST: ps2, COURSE_DOCTOR_VOLUMES_DIR: volumes };
    const unmounted = runDoctor([GOOD, '--only', 'environment', '--receipt-dir', dir], { ...env, COURSE_DOCTOR_DISKUTIL: bad });
    assert.notEqual(unmounted.status, 0);
    assert.match(unmounted.out, /Storage Unit 26197317-E479-4856-A823-11F9999EC1CD is not mounted/);
    const absent = path.join(dir, 'diskutil-absent.mjs');
    fs.writeFileSync(absent, 'console.log("Mounted: No");\n');
    const offline = runDoctor([GOOD, '--only', 'environment', '--receipt-dir', dir], { ...env, COURSE_DOCTOR_DISKUTIL: absent });
    assert.notEqual(offline.status, 0);
    assert.match(offline.out, /Storage Unit 26197317-E479-4856-A823-11F9999EC1CD is not mounted/);
    const mounted = runDoctor([GOOD, '--only', 'environment', '--receipt-dir', dir], { ...env, COURSE_DOCTOR_DISKUTIL: good });
    assert.equal(mounted.status, 0, mounted.out);
    assert.match(mounted.out, /environment PASS/);
  } finally {
    rmrf(dir);
  }
});

test('planted fault: a process-list probe that errors is a FAIL, not a pass', () => {
  const dir = tmp('doctor-env');
  try {
    const r = runDoctor([GOOD, '--only', 'environment', '--receipt-dir', dir], { COURSE_DOCTOR_PROCESS_LIST: path.join(dir, 'does-not-exist.txt') });
    assert.notEqual(r.status, 0);
    assert.match(r.out, /environment FAIL/);
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- exclusions (AC-2 reasons)

test('parity: every not-course-content exclusion carries a proof, and no entry has a free-text limit', () => {
  const nc = EXCLUSIONS.exclusions.filter((e) => e.class === 'not-course-content');
  assert.ok(nc.length > 0);
  for (const e of nc) assert.ok(doctor.PROOF_KINDS.has(e.proof), `no proof for ${e.command}`);
  for (const e of EXCLUSIONS.exclusions) assert.ok(!Object.hasOwn(e, 'limit'), `free-text limit on ${e.command}`);
  for (const e of EXCLUSIONS.exclusions.filter((x) => x.class === 'unproven')) assert.ok(e.limit_id, `unproven entry without limit_id: ${e.command}`);
});

test('validateConfig: a not-course-content entry without proof, a free-text limit, and an unproven entry without an id are each rejected', () => {
  const clone = () => JSON.parse(JSON.stringify(EXCLUSIONS));
  const base = doctor.validateConfig(clone());
  assert.deepEqual(base, []);
  const noProof = clone();
  delete noProof.exclusions.find((e) => e.class === 'not-course-content').proof;
  assert.ok(doctor.validateConfig(noProof).some((p) => /no proof/.test(p)), 'proof removed');
  const limit = clone();
  limit.exclusions.find((e) => e.class === 'not-course-content').limit = 'Named limit: trust me';
  assert.ok(doctor.validateConfig(limit).some((p) => /free-text "limit"/.test(p)), 'limit added');
  const fault = clone();
  fault.exclusions.find((e) => e.class === 'not-course-content').proof = 'fault';
  assert.ok(doctor.validateConfig(fault).some((p) => /needs a plant/.test(p)), 'fault proof without a plant');
  const unproven = clone();
  delete unproven.exclusions.find((e) => e.class === 'unproven').limit_id;
  assert.ok(doctor.validateConfig(unproven).some((p) => /needs a limit_id/.test(p)), 'unproven without id');
});

test('parity: the read probe finds zero reads under the target course for every probe-proof exclusion', async () => {
  const pr = EXCLUSIONS.exclusions.filter((e) => e.class === 'not-course-content' && e.proof === 'probe');
  assert.ok(pr.length >= 5);
  const rc = tmp('doctor-rc');
  try {
    const args = [GOOD, '--probe-reads', '--receipt-dir', rc];
    for (const e of pr) args.push('--force-run', e.command);
    const r = await runDoctorAsync(args);
    for (const e of pr) assert.ok(r.out.includes(`PROBE-RAN ${e.command}`), `the probe did not run ${e.command}`);
    assert.ok(!/READS-TARGET/.test(r.out), r.out.split('\n').filter((l) => /READS-TARGET/.test(l)).join('\n'));
  } finally {
    rmrf(rc);
  }
});

test('test:unit scope: derived from the worktree; only tests that read data/courses and name no other course; never the pg test', () => {
  const all = doctor.courseTestFiles(REPO);
  assert.ok(all.length >= 4, JSON.stringify(all));
  assert.ok(!all.some((t) => /\.pg\.test\./.test(t.rel)), 'pg test must not be listed');
  const mine = doctor.unitTestFilesFor(REPO, GOOD);
  assert.ok(mine.includes('src/lib/lms/catalog-ids.test.ts'), mine.join(','));
  for (const t of all.filter((x) => x.names.some((n) => n !== GOOD))) assert.ok(!mine.includes(t.rel), `${t.rel} names another course but is listed`);
  assert.ok(doctor.toolFiles([doctor.expandCheck({ command: 'npm run test:unit', override: { command: '@vitest-course' } }, GOOD, {}, '', mine)]).includes('src/lib/lms/catalog-ids.test.ts'), 'unit test files are part of the tools hash');
  assert.throws(() => doctor.expandCheck({ command: 'npm run test:unit', override: { command: '@vitest-course' } }, GOOD, {}, '', []), /cannot be scoped/);
});

test('parity: no setup-or-checker-self-test exclusion reads the target course folder (read probe)', async () => {
  const st = EXCLUSIONS.exclusions.filter((e) => e.class === 'setup-or-checker-self-test' && /^npm run test:/.test(e.command));
  assert.ok(st.length > 10);
  const rc = tmp('doctor-rc');
  try {
    const args = [GOOD, '--probe-reads', '--receipt-dir', rc];
    for (const e of st) args.push('--force-run', e.command);
    const r = await runDoctorAsync(args);
    for (const e of st) assert.ok(r.out.includes(`PROBE-RAN ${e.command}`), `the probe did not run ${e.command}`);
    assert.ok(!/READS-TARGET/.test(r.out), r.out.split('\n').filter((l) => /READS-TARGET/.test(l)).join('\n'));
  } finally {
    rmrf(rc);
  }
});

test('parity: the read probe can fail (positive control): a command that reads the course folder is reported', async () => {
  // Uses the real runner on a throwaway exclusions file whose "self-test" reads the target folder.
  const dir = tmp('doctor-probe-control');
  try {
    const exFile = path.join(dir, 'ex.json');
    fs.writeFileSync(exFile, JSON.stringify({ exclusions: [{ command: 'npm run test:zz-reader', class: 'setup-or-checker-self-test', reason: 'positive control for the read probe' }], overrides: [] }));
    const ci = path.join(dir, 'ci.yml');
    fs.writeFileSync(ci, 'jobs:\n  a:\n    steps:\n      - uses: actions/checkout@x\n      - run: npm run test:zz-reader\n');
    // package.json is read from the repo, so the reader command is given as a literal shell command instead.
    fs.writeFileSync(ci, 'jobs:\n  a:\n    steps:\n      - uses: actions/checkout@x\n      - run: node -e "require(\'fs\').readdirSync(\'data/courses/' + GOOD + '\')"\n');
    fs.writeFileSync(exFile, JSON.stringify({ exclusions: [{ command: 'node -e "require(\'fs\').readdirSync(\'data/courses/' + GOOD + '\')"', class: 'setup-or-checker-self-test', reason: 'positive control for the read probe' }], overrides: [] }));
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', exFile, '--probe-reads', '--force-run', 'node -e "require(\'fs\').readdirSync(\'data/courses/' + GOOD + '\')"', '--receipt-dir', dir]);
    assert.match(r.out, /READS-TARGET/, r.out.slice(-1500));
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- K1: CI wiring and self-recursion

test('parity: package.json defines course:doctor, course:lock and test:course-tools; ci.yml runs the last in its own job', () => {
  const scripts = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).scripts;
  assert.match(scripts['course:doctor'] || '', /course-doctor\.mjs/);
  assert.match(scripts['course:lock'] || '', /course-lock\.mjs/);
  const tools = scripts['test:course-tools'] || '';
  for (const f of ['course-doctor.test.mjs', 'course-doctor.history.test.mjs', 'course-lock.test.mjs']) assert.ok(tools.includes(f), `test:course-tools must run ${f}`);
  const text = fs.readFileSync(CI_YML, 'utf8');
  const steps = doctor.parseCiRunSteps(text);
  assert.ok(steps.some((s) => s.job === 'course-tools-tests' && s.command === 'npm run test:course-tools'), 'ci.yml job course-tools-tests has no test:course-tools step');
  assert.ok(!steps.some((s) => s.job !== 'course-tools-tests' && s.command === 'npm run test:course-tools'), 'no other job may run the course tools suite');
  const block = text.match(/^  course-tools-tests:\n([\s\S]*?)(?=^  [A-Za-z0-9_-]+:\n)/m);
  assert.ok(block, 'job course-tools-tests not found');
  assert.match(block[1], /^    timeout-minutes: \d+$/m, 'the job needs its own timeout-minutes');
  assert.match(block[1], /node-version: \$\{\{ env\.NODE_VERSION \}\}/, 'the job needs the Node setup');
  assert.match(block[1], /run: npm ci/, 'the job needs npm ci');
});

test('parity: the doctor-self-test class is valid for exactly one command, npm run test:course-tools', () => {
  const real = EXCLUSIONS.exclusions.filter((e) => e.class === 'doctor-self-test');
  assert.deepEqual(real.map((e) => e.command), ['npm run test:course-tools']);
  assert.deepEqual(doctor.validateConfig(EXCLUSIONS), []);
  const bad = JSON.parse(JSON.stringify(EXCLUSIONS));
  bad.exclusions.find((e) => e.command === 'npm run test:evidence-ledger').class = 'doctor-self-test';
  assert.ok(doctor.validateConfig(bad).some((p) => /doctor-self-test/.test(p)));
  const missing = JSON.parse(JSON.stringify(EXCLUSIONS));
  missing.exclusions = missing.exclusions.filter((e) => e.class !== 'doctor-self-test');
  assert.ok(doctor.validateConfig(missing).length > 0, 'dropping the exclusion must be reported');
  const steps = doctor.parseCiRunSteps(fs.readFileSync(CI_YML, 'utf8'));
  const plan = doctor.planChecks(steps, EXCLUSIONS);
  assert.ok(plan.excluded.some((c) => c.command === 'npm run test:course-tools' && c.class === 'doctor-self-test'));
  assert.ok(!plan.run.some((c) => c.command === 'npm run test:course-tools'));
});

test('parity: --force-run refuses the doctor self-test, and a doctor started under a doctor run fails at once', async () => {
  const r = await runDoctorAsync([GOOD, '--force-run', 'npm run test:course-tools', '--receipt-dir', tmp('doctor-rc')]);
  assert.notEqual(r.status, 0);
  assert.match(r.out, /doctor-self-test/);
  const nested = await runDoctorAsync([GOOD, '--only', 'environment', '--receipt-dir', tmp('doctor-rc')], { COURSE_DOCTOR_ACTIVE: '1' });
  assert.notEqual(nested.status, 0);
  assert.match(nested.out, /^recursion FAIL/m);
});

// ---------------------------------------------------------------- K2: no false PASS on an empty or short plan

test('parity: only ci.yml-derived checks count toward PASS on a full run', () => {
  const env = { name: 'environment', status: 'PASS' };
  const img = { name: 'image-prompt', status: 'PASS' };
  assert.equal(doctor.summarise([env, img]).result, 'FAIL');
  assert.equal(doctor.summarise([env, img, { name: 'check:x', status: 'PASS', ci: true }]).result, 'PASS');
  assert.equal(doctor.summarise([env, img], { partial: true }).result, 'PASS');
});

test('parity: a ci.yml whose steps no longer parse (re-indented) exits non-zero with a ci-plan FAIL', async () => {
  const dir = tmp('doctor-k2');
  try {
    const shifted = fs.readFileSync(CI_YML, 'utf8').split('\n').map((l) => (/^ {6,}/.test(l) ? l.slice(2) : l)).join('\n');
    const copy = path.join(dir, 'ci.yml');
    fs.writeFileSync(copy, shifted);
    const r = await runDoctorAsync([GOOD, '--ci-yml', copy, '--receipt-dir', dir]);
    assert.notEqual(r.status, 0, r.out.slice(-800));
    assert.match(r.out, /ci-plan FAIL/);
    assert.match(r.out, /parsed \d+ run steps, expected >= \d+/);
  } finally {
    rmrf(dir);
  }
});

test('parity: a stale exclusion is printed as a FAIL line and fails the run', async () => {
  const dir = tmp('doctor-k2');
  try {
    const ex = JSON.parse(JSON.stringify(EXCLUSIONS));
    ex.exclusions.push({ command: 'npm run zz-no-longer-in-ci', class: 'needs-database', reason: 'planted stale exclusion for the test' });
    const f = path.join(dir, 'ex.json');
    fs.writeFileSync(f, JSON.stringify(ex));
    const r = await runDoctorAsync([GOOD, '--exclusions', f, '--receipt-dir', dir]);
    assert.notEqual(r.status, 0, r.out.slice(-800));
    assert.match(r.out, /stale-exclusion FAIL/);
    assert.ok(r.out.includes('npm run zz-no-longer-in-ci'));
  } finally {
    rmrf(dir);
  }
});

test('parity: a check killed by the timeout says so in its detail', async () => {
  const dir = tmp('doctor-k2');
  try {
    const cmd = 'node -e "setTimeout(() => {}, 120000)"';
    fs.writeFileSync(path.join(dir, 'ci.yml'), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@x\n      - run: ${cmd}\n`);
    fs.writeFileSync(path.join(dir, 'ex.json'), JSON.stringify({ exclusions: [], overrides: [], minRunSteps: 0, minParsedSteps: 0 }));
    const r = await runDoctorAsync([GOOD, '--ci-yml', path.join(dir, 'ci.yml'), '--exclusions', path.join(dir, 'ex.json'), '--receipt-dir', dir], { COURSE_DOCTOR_TIMEOUT_MS: '2000' });
    assert.notEqual(r.status, 0);
    assert.match(r.out, /killed after \d+(\.\d+)?s timeout/);
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- K3(e): a lost lock fails the run

test('lock: doctor with --holder fails when the lock was stolen, refused or the lock script is missing; passes when held', async () => {
  const dir = tmp('doctor-lock');
  try {
    const lockCli = path.join(HERE, 'course-lock.mjs');
    const env = { COURSE_LOCK_DIR: dir, COURSE_LOCK_TOKEN_DIR: path.join(dir, 'tokens') }; // never the real git dir
    const lock = (...a) => spawnSync(process.execPath, [lockCli, ...a], { encoding: 'utf8', env: { ...process.env, ...env } });
    const base = [GOOD, '--only', 'environment', '--receipt-dir', dir, '--holder', 'alpha'];
    const claimed = lock('claim', GOOD, '--holder', 'alpha', '--ttl-seconds', '0');
    const tok = claimed.stdout.match(/token ([0-9a-f]{32})/)[1];

    const held = await runDoctorAsync([...base, '--token', tok], env);
    assert.equal(held.status, 0, held.out);
    assert.match(held.out, /^lock PASS /m);

    assert.equal(lock('renew', GOOD, '--holder', 'alpha', '--token', tok, '--ttl-seconds', '0').status, 0); // expire it again
    assert.equal(lock('steal', GOOD, '--holder', 'beta').status, 0);
    const stolen = await runDoctorAsync([...base, '--token', tok], env);
    assert.notEqual(stolen.status, 0, stolen.out);
    assert.match(stolen.out, /^lock FAIL /m);

    const noTok = await runDoctorAsync(base, env);
    assert.notEqual(noTok.status, 0, noTok.out);
    assert.match(noTok.out, /^lock FAIL /m);

    const missing = await runDoctorAsync([...base, '--token', tok, '--lock-script', path.join(dir, 'no-such-lock.mjs')], env);
    assert.notEqual(missing.status, 0, missing.out);
    assert.match(missing.out, /^lock FAIL /m);

    const printOnly = await runDoctorAsync([GOOD, '--only', 'environment', '--receipt-dir', dir], env);
    assert.equal(printOnly.status, 0, printOnly.out);
    assert.doesNotMatch(printOnly.out, /^lock /m);
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- K4: receipt bound to the checked snapshot

function miniPlan(dir, steps) {
  const ci = path.join(dir, 'ci.yml');
  fs.writeFileSync(ci, `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@x\n${steps.map((c) => `      - run: ${c}`).join('\n')}\n`);
  const ex = path.join(dir, 'ex.json');
  const self = EXCLUSIONS.exclusions.find((e) => e.class === 'doctor-self-test');
  fs.writeFileSync(ex, JSON.stringify({ exclusions: [self], overrides: [], minParsedSteps: 0, minRunSteps: 0 }));
  return { ci, ex };
}

test('receipt: carries the snapshot hash and the plan counts and file hashes', async () => {
  const dir = tmp('doctor-k4');
  try {
    const { ci, ex } = miniPlan(dir, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir]);
    assert.equal(r.status, 0, r.out.slice(-1500));
    const rc = JSON.parse(fs.readFileSync(path.join(dir, `${GOOD}.json`), 'utf8'));
    const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    assert.equal(rc.result, 'PASS');
    assert.equal(rc.ci_steps_parsed, 2);
    assert.equal(rc.ci_checks_run, 1);
    assert.equal(rc.excluded, 1);
    assert.equal(rc.ci_sha256, sha(ci));
    assert.equal(rc.exclusions_sha256, sha(ex));
    assert.equal(rc.course_tree_hash, doctor.courseTreeHash(REPO, GOOD));
    assert.match(r.out, /ci_steps_parsed=2 ci_checks_run=1 excluded=1/);
    assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')).length, 0, 'no temp file left behind');
  } finally {
    rmrf(dir);
  }
});

test('receipt: a course change during the run prints "course changed during run" and records FAIL', async () => {
  const dir = tmp('doctor-k4');
  const root = cloneOnce();
  const plant = path.join(root, 'data', 'courses', GOOD, 'zz-k4-plant.txt');
  try {
    rmrf(plant);
    const cmd = `node -e "require('fs').writeFileSync(process.argv[1], 'x')" ${shArg(plant.replace(/\\/g, '/'))}`;
    const { ci, ex } = miniPlan(dir, [cmd, 'npm run test:course-tools']);
    const r = await runIn(root, [GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir]);
    assert.notEqual(r.status, 0, r.out.slice(-1500));
    assert.match(r.out, /course changed during run/);
    const rc = JSON.parse(fs.readFileSync(path.join(dir, `${GOOD}.json`), 'utf8'));
    assert.equal(rc.result, 'FAIL');
  } finally {
    rmrf(plant);
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- K6: the sandbox always has an owner

function tempEnv(dir) {
  return { TEMP: dir, TMP: dir, TMPDIR: dir };
}

test('cleanup: a sandbox build that fails part way leaves no temp directory behind', async () => {
  const dir = tmp('doctor-k6');
  try {
    const work = path.join(dir, 'tmp');
    fs.mkdirSync(work);
    const overlay = path.join(dir, 'overlay');
    fs.mkdirSync(path.join(overlay, 'package.json'), { recursive: true }); // a directory where the repo has a file
    fs.writeFileSync(path.join(overlay, 'package.json', 'x'), 'x');
    const { ci, ex } = miniPlan(dir, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', ex, '--overlay', overlay, '--receipt-dir', dir], tempEnv(work));
    assert.notEqual(r.status, 0, r.out.slice(-800));
    assert.deepEqual(fs.readdirSync(work).filter((n) => n.startsWith('course-doctor-')), [], 'a sandbox directory was leaked');
  } finally {
    rmrf(dir);
  }
});

test('cleanup: a sandbox that cannot be removed is reported with its path, not swallowed', async () => {
  const dir = tmp('doctor-k6');
  try {
    const work = path.join(dir, 'tmp');
    fs.mkdirSync(work);
    const hook = path.join(dir, 'no-rm.cjs');
    fs.writeFileSync(hook, `'use strict';
const fs = require('node:fs');
const orig = fs.rmSync;
fs.rmSync = function (p, ...rest) {
  if (String(p).includes('course-doctor-')) { const e = new Error('EBUSY: planted removal failure'); e.code = 'EBUSY'; throw e; }
  return orig.call(this, p, ...rest);
};
`);
    const { ci, ex } = miniPlan(dir, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir], { ...tempEnv(work), NODE_OPTIONS: nodeRequireOption(hook) });
    assert.match(r.out, /warn: sandbox not removed: .*course-doctor-.*: .*planted removal failure/);
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- D5: --only names must exist

test('only: a value that names no check is a usage error (exit 2) naming the value', async () => {
  const dir = tmp('doctor-d5');
  try {
    const ok = await runDoctorAsync([GOOD, '--only', 'environment', '--receipt-dir', dir]);
    assert.equal(ok.status, 0, ok.out);
    const r = await runDoctorAsync([GOOD, '--only', 'environment', '--only', 'check:zz-typo', '--receipt-dir', dir]);
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, /check:zz-typo/);
    assert.doesNotMatch(r.out, /^environment (PASS|FAIL)/m, 'nothing may run when an --only value is wrong');
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- D2: receipt lifecycle

test('receipt lifecycle: a full run records RUNNING before any check runs, and ends with the real result', async () => {
  const dir = tmp('doctor-d2');
  try {
    const rcFile = path.join(dir, `${GOOD}.json`);
    fs.writeFileSync(rcFile, JSON.stringify({ result: 'PASS', note: 'stale receipt from an earlier run' }));
    // The check reads the receipt while it runs: it exits 0 only if the receipt says RUNNING.
    const probe = `node -e "const r=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));process.exit(r.result==='RUNNING'&&r.started_at&&r.ci_sha256&&r.exclusions_sha256?0:1)" ${shArg(rcFile.replace(/\\/g, '/'))}`;
    const { ci, ex } = miniPlan(dir, [probe, 'npm run test:course-tools']);
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir]);
    assert.equal(r.status, 0, r.out.slice(-1500));
    assert.equal(JSON.parse(fs.readFileSync(rcFile, 'utf8')).result, 'PASS');
  } finally {
    rmrf(dir);
  }
});

test('receipt lifecycle: a sandbox that cannot be built is recorded as sandbox FAIL and replaces an old PASS receipt', async () => {
  const dir = tmp('doctor-d2');
  try {
    const rcFile = path.join(dir, `${GOOD}.json`);
    fs.writeFileSync(rcFile, JSON.stringify({ result: 'PASS', note: 'stale receipt from an earlier run' }));
    const overlay = path.join(dir, 'overlay');
    fs.mkdirSync(path.join(overlay, 'package.json'), { recursive: true }); // a directory where the repo has a file
    fs.writeFileSync(path.join(overlay, 'package.json', 'x'), 'x');
    const { ci, ex } = miniPlan(dir, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runDoctorAsync([GOOD, '--ci-yml', ci, '--exclusions', ex, '--overlay', overlay, '--receipt-dir', dir]);
    assert.notEqual(r.status, 0, r.out.slice(-1500));
    assert.match(r.out, /^sandbox FAIL /m);
    assert.match(r.out, /course-doctor: RESULT FAIL/);
    const rc = JSON.parse(fs.readFileSync(rcFile, 'utf8'));
    assert.equal(rc.result, 'FAIL');
    assert.ok(rc.per_check.some((c) => c.name === 'sandbox' && c.status === 'FAIL'));
  } finally {
    rmrf(dir);
  }
});

// ---------------------------------------------------------------- D1 / D8: one owner for the course's files; the receipt names the code

// A throwaway copy of this worktree (a git repo with the same scripts) so a plant test never
// writes into the real repo. Built once; each test restores what it changes.
let cloneDir = null;
function cloneOnce() {
  if (!cloneDir) cloneDir = doctor.buildSandbox({ repo: REPO, slug: GOOD });
  return cloneDir;
}
after(() => {
  if (cloneDir) doctor.removeSandbox(cloneDir);
});

function runIn(root, args, env = {}) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'course-doctor.mjs'), ...args], { cwd: root, env: doctorTestEnv(env) });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (status) => resolve({ status, out }));
  });
}

test('courseInputs: covers data and public, ignores what git ignores, and the hash follows it', () => {
  const root = cloneOnce();
  const rel = (p) => p.split(path.sep).join('/');
  const data = path.join(root, 'data', 'courses', GOOD);
  const pub = path.join(root, 'public', 'courses', GOOD);
  fs.mkdirSync(pub, { recursive: true });
  const files = [path.join(pub, 'zz-d1.txt'), path.join(data, '.DS_Store')];
  try {
    const h0 = doctor.courseTreeHash(root, GOOD);
    fs.writeFileSync(path.join(data, '.DS_Store'), 'finder noise');
    assert.equal(doctor.courseTreeHash(root, GOOD), h0, 'an ignored .DS_Store must not change the hash');
    fs.writeFileSync(path.join(pub, 'zz-d1.txt'), 'a');
    const h1 = doctor.courseTreeHash(root, GOOD);
    assert.notEqual(h1, h0, 'a file under public/courses/<slug> must change the hash');
    const inputs = doctor.courseInputs(root, GOOD).map(rel);
    assert.ok(inputs.includes(`public/courses/${GOOD}/zz-d1.txt`));
    assert.ok(!inputs.some((p) => p.endsWith('.DS_Store')));
    assert.ok(inputs.some((p) => p.startsWith(`data/courses/${GOOD}/`)));
  } finally {
    for (const f of files) rmrf(f);
  }
});

test('courseInputs: sandbox copies of the course are real copies, never hard links', () => {
  const root = cloneOnce();
  const big = path.join(root, 'public', 'courses', GOOD, 'zz-big.bin');
  fs.mkdirSync(path.dirname(big), { recursive: true });
  fs.writeFileSync(big, Buffer.alloc(200 * 1024, 7)); // over the old 100 KB link threshold, not a text extension
  let sb = null;
  try {
    sb = doctor.buildSandbox({ repo: root, slug: GOOD });
    const copy = path.join(sb, 'public', 'courses', GOOD, 'zz-big.bin');
    assert.ok(fs.existsSync(copy));
    assert.equal(fs.statSync(copy).nlink, 1, 'a course file must be copied, not linked');
    assert.equal(fs.statSync(big).nlink, 1);
  } finally {
    rmrf(big);
    if (sb) doctor.removeSandbox(sb);
  }
});

test('sandbox: no file is hard-linked, so a write in the sandbox never reaches the worktree (non-course file)', () => {
  const root = cloneOnce();
  const big = path.join(root, 'public', 'zz-other-big.bin');
  fs.writeFileSync(big, Buffer.alloc(200 * 1024, 7)); // outside the course, over the old 100 KB link threshold
  let sb = null;
  try {
    sb = doctor.buildSandbox({ repo: root, slug: GOOD });
    const copy = path.join(sb, 'public', 'zz-other-big.bin');
    assert.ok(fs.existsSync(copy));
    assert.equal(fs.statSync(copy).nlink, 1, 'a non-course file must be copied, not linked');
    const fd = fs.openSync(copy, 'r+');
    fs.writeSync(fd, Buffer.from([66]), 0, 1, 65);
    fs.closeSync(fd);
    assert.equal(fs.readFileSync(big)[65], 7, 'a write in the sandbox changed the worktree file');
  } finally {
    rmrf(big);
    if (sb) doctor.removeSandbox(sb);
  }
});

test('receipt: a rewrite under public/courses/<slug> during the run is a course change (temp clone)', async () => {
  const root = cloneOnce();
  const dir = tmp('doctor-d1');
  const plant = path.join(root, 'public', 'courses', GOOD, 'zz-d1-run.txt');
  try {
    fs.mkdirSync(path.dirname(plant), { recursive: true });
    fs.writeFileSync(plant, 'before');
    const cmd = `node -e "require('fs').writeFileSync(process.argv[1], 'after')" ${shArg(plant.replace(/\\/g, '/'))}`;
    const { ci, ex } = miniPlan(dir, [cmd, 'npm run test:course-tools']);
    const r = await runIn(root, [GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir]);
    assert.notEqual(r.status, 0, r.out.slice(-1500));
    assert.match(r.out, /course changed during run/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, `${GOOD}.json`), 'utf8')).result, 'FAIL');
  } finally {
    rmrf(plant);
    rmrf(dir);
  }
});

// D8
const gitOut = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout.trim();

test('tools hash: changes with an executed script or the lockfile, not with an unrelated one', () => {
  const root = tmp('doctor-d8');
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.writeFileSync(path.join(root, 'package-lock.json'), '{"lock":1}');
    fs.writeFileSync(path.join(root, 'scripts', 'check-a.mjs'), 'a1');
    fs.writeFileSync(path.join(root, 'scripts', 'check-b.mjs'), 'b1');
    fs.writeFileSync(path.join(root, 'scripts', 'course-doctor.mjs'), 'd1');
    const cmds = ['node scripts/check-a.mjs --x'];
    const h0 = doctor.toolsSha256(root, cmds);
    assert.match(h0, /^[0-9a-f]{64}$/);
    fs.writeFileSync(path.join(root, 'scripts', 'check-b.mjs'), 'b2');
    assert.equal(doctor.toolsSha256(root, cmds), h0, 'a script no check ran must not matter');
    fs.writeFileSync(path.join(root, 'scripts', 'check-a.mjs'), 'a2');
    const h1 = doctor.toolsSha256(root, cmds);
    assert.notEqual(h1, h0, 'one changed byte in an executed check script');
    fs.writeFileSync(path.join(root, 'scripts', 'course-doctor.mjs'), 'd2');
    const h2 = doctor.toolsSha256(root, cmds);
    assert.notEqual(h2, h1, 'the doctor itself is part of the hash');
    fs.writeFileSync(path.join(root, 'package-lock.json'), '{"lock":2}');
    assert.notEqual(doctor.toolsSha256(root, cmds), h2, 'the lockfile is part of the hash');
  } finally {
    rmrf(root);
  }
});

test('tools hash: the real plan hashes the real check scripts', () => {
  const steps = doctor.parseCiRunSteps(fs.readFileSync(CI_YML, 'utf8'));
  const plan = doctor.planChecks(steps, EXCLUSIONS);
  const scripts = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).scripts;
  const cmds = plan.run.map((c) => doctor.expandCheck(c, GOOD, scripts, '', doctor.unitTestFilesFor(REPO, GOOD)));
  const files = doctor.toolFiles(cmds);
  assert.ok(files.includes('scripts/course-doctor.mjs'));
  assert.ok(files.includes('scripts/lib/shell-quote.mjs'), 'the quoting helper is doctor code: it is in the tools hash');
  assert.ok(files.filter((f) => /scripts\/(check|audit)-/.test(f)).length >= 5, files.join(','));
  for (const f of files) assert.ok(fs.existsSync(path.join(REPO, f)), `${f} is named by the plan but missing`);
});

test('receiptPath: throws when git cannot name the common dir, and the CLI writes no receipt under the repo root', async () => {
  const root = tmp('doctor-d8');
  try {
    assert.throws(() => doctor.receiptPath(root, 'zz'), /git/i);
    fs.mkdirSync(path.join(root, 'scripts', 'lib'), { recursive: true });
    installDoctor(root);
    fs.copyFileSync(path.join(HERE, 'lib', 'is-entry-point.mjs'), path.join(root, 'scripts', 'lib', 'is-entry-point.mjs'));
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: {} }));
    fs.mkdirSync(path.join(root, 'data', 'courses', 'zz'), { recursive: true });
    fs.writeFileSync(path.join(root, 'data', 'courses', 'zz', 'a.txt'), 'x');
    const { ci, ex } = miniPlan(root, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runIn(root, ['zz', '--ci-yml', ci, '--exclusions', ex]);
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /git/i);
    assert.ok(!fs.existsSync(path.join(root, 'course-doctor')), 'no receipt directory may appear in the repo root');
    assert.ok(!fs.existsSync(path.join(root, 'zz.json')));
  } finally {
    rmrf(root);
  }
});

test('receipt: names the head, the worktree and the tools; two worktrees of one repo get different worktree fields', async () => {
  const base = tmp('doctor-d8wt');
  try {
    const main = path.join(base, 'main');
    const second = path.join(base, 'second');
    fs.mkdirSync(path.join(main, 'scripts', 'lib'), { recursive: true });
    installDoctor(main);
    fs.copyFileSync(path.join(HERE, 'lib', 'is-entry-point.mjs'), path.join(main, 'scripts', 'lib', 'is-entry-point.mjs'));
    fs.writeFileSync(path.join(main, 'package.json'), JSON.stringify({ scripts: {} }));
    fs.writeFileSync(path.join(main, 'package-lock.json'), '{}');
    fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
    fs.mkdirSync(path.join(main, 'data', 'courses', 'zz'), { recursive: true });
    fs.writeFileSync(path.join(main, 'data', 'courses', 'zz', 'a.txt'), 'x');
    const g = (cwd, ...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }).status, 0, a.join(' '));
    g(main, 'init', '-q');
    g(main, 'add', '-A');
    g(main, 'commit', '-q', '-m', 'one');
    g(main, 'worktree', 'add', '-q', second);
    const { ci, ex } = miniPlan(base, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    for (const wt of [main, second]) fs.mkdirSync(path.join(wt, 'node_modules', '.bin'), { recursive: true });
    const a = await runIn(main, ['zz', '--ci-yml', ci, '--exclusions', ex]);
    assert.equal(a.status, 0, a.out.slice(-1500));
    const fromSecond = JSON.parse(fs.readFileSync(doctor.receiptPath(second, 'zz'), 'utf8'));
    assert.equal(fromSecond.worktree, doctor.worktreeId(main));
    assert.notEqual(fromSecond.worktree, doctor.worktreeId(second), 'a receipt written in one worktree must not read as the other worktree\'s');
    assert.equal(fromSecond.head_sha, gitOut(main, 'rev-parse', 'HEAD'));
    assert.match(fromSecond.tools_sha256, /^[0-9a-f]{64}$/);
    assert.equal(fromSecond.tools_sha256, doctor.toolsSha256(main, ['node -e "process.exit(0)"']));
    const b = await runIn(second, ['zz', '--ci-yml', ci, '--exclusions', ex]);
    assert.equal(b.status, 0, b.out.slice(-1500));
    const afterB = JSON.parse(fs.readFileSync(doctor.receiptPath(main, 'zz'), 'utf8'));
    assert.equal(afterB.worktree, doctor.worktreeId(second));
    assert.notEqual(afterB.worktree, fromSecond.worktree);
  } finally {
    rmrf(base);
  }
});

test('courseInputs: a committed course file deleted from the worktree fails the doctor, naming it; restored, it passes', async () => {
  const base = tmp('doctor-deleted');
  try {
    const main = path.join(base, 'main');
    fs.mkdirSync(path.join(main, 'scripts', 'lib'), { recursive: true });
    installDoctor(main);
    fs.copyFileSync(path.join(HERE, 'lib', 'is-entry-point.mjs'), path.join(main, 'scripts', 'lib', 'is-entry-point.mjs'));
    fs.writeFileSync(path.join(main, 'package.json'), JSON.stringify({ scripts: {} }));
    fs.writeFileSync(path.join(main, 'package-lock.json'), '{}');
    fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
    fs.mkdirSync(path.join(main, 'data', 'courses', 'zz'), { recursive: true });
    fs.writeFileSync(path.join(main, 'data', 'courses', 'zz', 'a.txt'), 'x');
    fs.writeFileSync(path.join(main, 'data', 'courses', 'zz', 'b.txt'), 'y');
    const g = (...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: main, encoding: 'utf8' }).status, 0, a.join(' '));
    g('init', '-q');
    g('add', '-A');
    g('commit', '-q', '-m', 'one');
    fs.mkdirSync(path.join(main, 'node_modules', '.bin'), { recursive: true });
    const { ci, ex } = miniPlan(base, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    fs.rmSync(path.join(main, 'data', 'courses', 'zz', 'b.txt'));
    assert.throws(() => doctor.courseInputs(main, 'zz'), (e) => e.code === 'DELETED_COURSE_INPUT' && /data\/courses\/zz\/b\.txt/.test(e.message));
    const red = await runIn(main, ['zz', '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', path.join(base, 'rc')]);
    assert.notEqual(red.status, 0, red.out.slice(-1500));
    assert.match(red.out, /data\/courses\/zz\/b\.txt/);
    assert.doesNotMatch(red.out, /RESULT PASS/);
    g('checkout', '--', 'data/courses/zz/b.txt');
    const green = await runIn(main, ['zz', '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', path.join(base, 'rc')]);
    assert.equal(green.status, 0, green.out.slice(-1500));
  } finally {
    rmrf(base);
  }
});

// ---------------------------------------------------------------- D1 addenda: a failed read must not look clean

test('courseInputs: a stat error other than ENOENT throws naming the path; ENOENT means not a file', () => {
  const root = cloneOnce();
  const pub = path.join(root, 'public', 'courses', GOOD);
  const target = path.join(pub, 'zz-stat.txt');
  fs.mkdirSync(pub, { recursive: true });
  fs.writeFileSync(target, 'x');
  const orig = fs.statSync;
  const failWith = (code) => {
    fs.statSync = function (p, ...rest) {
      if (String(p).replace(/\\/g, '/').endsWith('/zz-stat.txt')) {
        const e = new Error(`${code}: planted stat failure`);
        e.code = code;
        throw e;
      }
      return orig.call(this, p, ...rest);
    };
  };
  try {
    failWith('EACCES');
    assert.throws(() => doctor.courseInputs(root, GOOD), /cannot stat course input .*zz-stat\.txt.*EACCES/);
    assert.throws(() => doctor.courseTreeHash(root, GOOD), /zz-stat\.txt/);
    fs.statSync = orig;
    failWith('ENOENT');
    assert.ok(!doctor.courseInputs(root, GOOD).some((p) => p.endsWith('zz-stat.txt')), 'a deleted file is simply not an input');
  } finally {
    fs.statSync = orig;
    rmrf(target);
  }
});

test('courseInputs: no files at all throws "no course inputs for <slug>"; one file returns it; the CLI exits 2', async () => {
  const root = cloneOnce();
  const slug = 'zz-d1-empty';
  const dir = path.join(root, 'data', 'courses', slug);
  const work = tmp('doctor-d1b');
  try {
    assert.throws(() => doctor.courseInputs(root, slug), new RegExp(`^Error: no course inputs for ${slug} \\(data/courses/${slug}, public/courses/${slug}\\)$`));
    fs.mkdirSync(dir, { recursive: true }); // a folder with no files is still no inputs
    const { ci, ex } = miniPlan(work, ['node -e "process.exit(0)"', 'npm run test:course-tools']);
    const r = await runIn(root, [slug, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', work]);
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, /no course inputs for zz-d1-empty/);
    assert.ok(!fs.existsSync(path.join(work, `${slug}.json`)), 'a usage error must not write a receipt');
    fs.writeFileSync(path.join(dir, 'a.txt'), 'x');
    assert.deepEqual(doctor.courseInputs(root, slug), [`data/courses/${slug}/a.txt`]);
  } finally {
    rmrf(dir);
    rmrf(work);
  }
});

// ---------------------------------------------------------------- D10(a): one owner for the receipt chain

test('receiptProvenance: equals the provenance fields of a full run, and only tools_sha256 moves when a check script changes', async () => {
  const base = tmp('doctor-d10');
  try {
    const main = path.join(base, 'main');
    fs.mkdirSync(path.join(main, 'scripts', 'lib'), { recursive: true });
    installDoctor(main);
    fs.copyFileSync(path.join(HERE, 'lib', 'is-entry-point.mjs'), path.join(main, 'scripts', 'lib', 'is-entry-point.mjs'));
    fs.writeFileSync(path.join(main, 'scripts', 'check-zz.mjs'), '// v1\nprocess.exit(0);\n');
    fs.writeFileSync(path.join(main, 'package.json'), JSON.stringify({ scripts: {} }));
    fs.writeFileSync(path.join(main, 'package-lock.json'), '{}');
    fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
    fs.mkdirSync(path.join(main, 'data', 'courses', 'zz'), { recursive: true });
    fs.writeFileSync(path.join(main, 'data', 'courses', 'zz', 'a.txt'), 'x');
    const g = (...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: main, encoding: 'utf8' }).status, 0, a.join(' '));
    g('init', '-q');
    g('add', '-A');
    g('commit', '-q', '-m', 'one');
    fs.mkdirSync(path.join(main, 'node_modules', '.bin'), { recursive: true });
    const { ci, ex } = miniPlan(base, ['node scripts/check-zz.mjs', 'npm run test:course-tools']);
    const run = await runIn(main, ['zz', '--ci-yml', ci, '--exclusions', ex]);
    assert.equal(run.status, 0, run.out.slice(-1500));
    const rc = JSON.parse(fs.readFileSync(doctor.receiptPath(main, 'zz'), 'utf8'));
    const prov = doctor.receiptProvenance(main, 'zz', { ciYml: ci, exclusions: ex });
    for (const k of Object.keys(prov)) assert.equal(rc[k], prov[k], `receipt field ${k} must equal the recomputed one`);
    assert.equal(prov.ci_checks_run, 1);
    assert.ok(doctor.PER_CHECK_TIMEOUT_MS >= 1000);
    fs.writeFileSync(path.join(main, 'scripts', 'check-zz.mjs'), '// v2\nprocess.exit(0);\n');
    const after = doctor.receiptProvenance(main, 'zz', { ciYml: ci, exclusions: ex });
    const moved = Object.keys(prov).filter((k) => prov[k] !== after[k]);
    assert.deepEqual(moved, ['tools_sha256']);
  } finally {
    rmrf(base);
  }
});

// ---------------------------------------------------------------- D3: one killTree

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
const waitFor = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
};
// A two-command body: the shell cannot exec the second-to-last command, so node is a grandchild.
const sleeperBody = (pidFile) => `node -e "require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 120000)" ${shArg(pidFile.replace(/\\/g, '/'))} && true`;

test('killTree: a timed-out check takes its grandchild with it and doctor exits promptly', async () => {
  const dir = tmp('doctor-d3');
  let pid = null;
  try {
    const pidFile = path.join(dir, 'pid');
    const { ci, ex } = miniPlan(dir, [sleeperBody(pidFile), 'npm run test:course-tools']);
    const child = spawn(process.execPath, [DOCTOR, GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir], { cwd: REPO, env: doctorTestEnv({ COURSE_DOCTOR_TIMEOUT_MS: '3000' }) });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const exited = new Promise((resolve) => child.on('close', (status) => resolve(status)));
    pid = Number(await waitFor(() => (fs.existsSync(pidFile) ? fs.readFileSync(pidFile, 'utf8') : null), 120000));
    assert.ok(pid > 0, `the check never started: ${out.slice(-800)}`);
    const t0 = Date.now();
    const status = await Promise.race([exited, new Promise((r) => setTimeout(() => r('hung'), 20000))]);
    assert.notEqual(status, 'hung', 'doctor did not exit within 20 s of the check starting (timeout 3 s)');
    assert.ok(Date.now() - t0 < 12000, `doctor took ${Date.now() - t0} ms after the check started`);
    assert.match(out, /killed after 3s timeout/);
    assert.equal(await waitFor(() => !alive(pid), 5000), true, `grandchild ${pid} is still running`);
  } finally {
    if (pid && alive(pid)) process.kill(pid, 'SIGKILL');
    rmrf(dir);
  }
});

test('killTree: SIGTERM to doctor kills every live check before it exits (POSIX only)', { skip: process.platform === 'win32' && 'Windows has no catchable SIGTERM; the signal path is run on the Mini' }, async () => {
  const dir = tmp('doctor-d3');
  let pid = null;
  try {
    const pidFile = path.join(dir, 'pid');
    const { ci, ex } = miniPlan(dir, [sleeperBody(pidFile), 'npm run test:course-tools']);
    const child = spawn(process.execPath, [DOCTOR, GOOD, '--ci-yml', ci, '--exclusions', ex, '--receipt-dir', dir], { cwd: REPO, env: doctorTestEnv() });
    const exited = new Promise((resolve) => child.on('close', (status) => resolve(status)));
    pid = Number(await waitFor(() => (fs.existsSync(pidFile) ? fs.readFileSync(pidFile, 'utf8') : null), 120000));
    assert.ok(pid > 0);
    child.kill('SIGTERM');
    assert.equal(await exited, 130);
    assert.equal(await waitFor(() => !alive(pid), 5000), true, `grandchild ${pid} survived SIGTERM`);
  } finally {
    if (pid && alive(pid)) process.kill(pid, 'SIGKILL');
    rmrf(dir);
  }
});

// One owner for quoting (scripts/lib/shell-quote.mjs). The whole file runs under a temp folder with a
// space (fixtures/course-doctor/spaced-tmp.mjs), so any path pasted unquoted into a command fails here,
// on every machine, not only on the Mac Mini's "/Volumes/Mini Mini 2T Storage".
test('quoting: the temp folder has a space, and a quoted path survives bash and NODE_OPTIONS as one value', () => {
  assert.ok(os.tmpdir().includes(' '), `spaced-tmp is not active: ${os.tmpdir()}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "it's spaced "));
  try {
    const target = path.join(dir, 'out file.txt').replace(/\\/g, '/');
    const bash = process.platform === 'win32' && fs.existsSync('C:/Program Files/Git/bin/bash.exe') ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
    const r = spawnSync(bash, ['-c', `node -e "require('fs').writeFileSync(process.argv[1], 'ok')" ${shArg(target)}`], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(target, 'utf8'), 'ok');
    // Windows forbids " in a file name; POSIX (the Mini, CI) also proves the escaped quote.
    const hook = path.join(dir, process.platform === 'win32' ? 'hook q.cjs' : 'hook "q".cjs');
    fs.writeFileSync(hook, "process.env.HOOK_RAN = '1'; require('fs').writeFileSync(process.env.HOOK_OUT, 'hooked');");
    const out = path.join(dir, 'hooked.txt');
    const n = spawnSync(process.execPath, ['-e', ''], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: nodeRequireOption(hook), HOOK_OUT: out } });
    assert.equal(n.status, 0, n.stderr);
    assert.equal(fs.readFileSync(out, 'utf8'), 'hooked');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- environment error (a tool that is not installed)
// GP-809 on the Mac Mini: node_modules was an old install without tsx; check:iicrc-compliance printed
// "Cannot find package 'tsx'" and the doctor reported a content FAIL for every raw CEC line in the repository.
// A missing tool is an environment error with its own exit code (3), never a content FAIL.

function envFixture(t, { installed = [], declared = ['tsx', 'vitest'], checkSource = 'process.exit(0);\n' } = {}) {
  const f = makeCourseRepo({ statusScript: null });
  t.after(f.cleanup);
  fs.writeFileSync(path.join(f.repo, 'package.json'), JSON.stringify({ scripts: { 'test:course-tools': 'true' }, devDependencies: Object.fromEntries(declared.map((n) => [n, '1.0.0'])) }));
  fs.mkdirSync(path.join(f.repo, 'node_modules', '.bin'), { recursive: true });
  for (const n of installed) {
    fs.mkdirSync(path.join(f.repo, 'node_modules', n), { recursive: true });
    fs.writeFileSync(path.join(f.repo, 'node_modules', n, 'package.json'), JSON.stringify({ name: n, version: '1.0.0' }));
  }
  fs.writeFileSync(path.join(f.repo, 'scripts', 'check-zz.mjs'), checkSource);
  const receipts = path.join(f.base, 'receipts');
  const run = () => {
    const r = spawnSync(process.execPath, [path.join(f.repo, 'scripts', 'course-doctor.mjs'), 'zz-course', '--receipt-dir', receipts], { cwd: f.repo, encoding: 'utf8', timeout: 300000, env: doctorTestEnv({ COURSE_DOCTOR_PROCESS_LIST: path.join(f.base, 'ps.txt') }) });
    return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, receipt: fs.existsSync(path.join(receipts, 'zz-course.json')) ? JSON.parse(fs.readFileSync(path.join(receipts, 'zz-course.json'), 'utf8')) : null };
  };
  fs.writeFileSync(path.join(f.base, 'ps.txt'), 'node unrelated\n');
  return { f, run };
}

test('environment error: missingPackages names a declared package that node_modules does not hold', (t) => {
  const { f } = envFixture(t, { installed: ['vitest'] });
  assert.deepEqual(doctor.missingPackages(f.repo), ['tsx']);
  fs.mkdirSync(path.join(f.repo, 'node_modules', 'tsx'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'node_modules', 'tsx', 'package.json'), '{}');
  assert.deepEqual(doctor.missingPackages(f.repo), []);
});

test('environment error: a declared tool that is not installed exits 3 before any check runs, and the receipt says ENVIRONMENT', (t) => {
  const { f, run } = envFixture(t, { installed: ['vitest'] });
  const r = run();
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /RESULT ENVIRONMENT-ERROR/);
  assert.match(r.out, /tsx/);
  assert.doesNotMatch(r.out, /check-zz/, 'no content check may run when the install is stale');
  assert.doesNotMatch(r.out, /RESULT (PASS|FAIL)/);
  assert.equal(r.receipt && r.receipt.result, 'ENVIRONMENT');
  void f;
});

test('environment error: green twin with tsx installed reaches a content verdict and exits 0', (t) => {
  const { run } = envFixture(t, { installed: ['vitest', 'tsx'] });
  const r = run();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /RESULT PASS/);
  assert.equal(r.receipt.result, 'PASS');
});

test('environment error: a check that cannot load an installed-looking package is an environment error, not a content FAIL', (t) => {
  const { run } = envFixture(t, {
    installed: ['vitest', 'tsx'],
    checkSource: "console.error(\"Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'left-pad' imported from /somewhere/x.mjs\");\nprocess.exit(1);\n",
  });
  const r = run();
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /RESULT ENVIRONMENT-ERROR/);
  assert.match(r.out, /left-pad/);
  assert.doesNotMatch(r.out, /RESULT FAIL/);
  assert.equal(r.receipt.result, 'ENVIRONMENT');
});

test('environment error: an ordinary content failure still exits 1 (the control for the leg above)', (t) => {
  const { run } = envFixture(t, { installed: ['vitest', 'tsx'], checkSource: "console.error('lesson one has a problem');\nprocess.exit(1);\n" });
  const r = run();
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /RESULT FAIL/);
  assert.equal(r.receipt.result, 'FAIL');
});

test('environment error: a missing relative module in a check is a code bug (exit 1), not a missing tool', (t) => {
  const { run } = envFixture(t, { installed: ['vitest', 'tsx'], checkSource: "console.error(\"Error [ERR_MODULE_NOT_FOUND]: Cannot find module './helper.mjs' imported from /somewhere/x.mjs\");\nprocess.exit(1);\n" });
  const r = run();
  assert.equal(r.status, 1, r.out);
});
