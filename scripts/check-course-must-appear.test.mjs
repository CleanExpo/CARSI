// Self-test for scripts/check-course-must-appear.mjs: each case plants a fault and the
// check must catch it, so a green run of the real check means something.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRules, svgVisibleText } from './check-course-must-appear.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-course-must-appear.mjs');
const svg = (lines) =>
  `<svg><title>asbestos in the title only</title><desc>peaking</desc>${lines
    .map((l) => `<text x="1" y="1">${l}</text>`)
    .join('')}</svg>`;
const quiz = (explanation) =>
  JSON.stringify({ quiz: { questions: [{ questionText: 'Held two visits. What is it?', explanation }] } });

function run(files, rules, extra = []) {
  const dir = mkdtempSync(path.join(tmpdir(), 'must-appear-'));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  writeFileSync(path.join(dir, 'rules.json'), JSON.stringify({ rules }));
  try {
    const out = execFileSync('node', [SCRIPT, '--root', dir, '--config', 'rules.json', ...extra], { encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout}${e.stderr}` };
  }
}

const R = (file, terms, extra = {}) => ({ course: 'c', lesson: '1', file, terms, ...extra });

test('passes when every term is present in visible SVG text', () => {
  const r = run({ 'd.svg': svg(['2. Asbestos: old floor?', 'Assess before lifting']) }, [R('d.svg', ['asbestos', 'assess before lifting'])]);
  assert.equal(r.code, 0, r.out);
});

test('planted fault: the action line removed from the diagram (round-2 finding 1) fails', () => {
  const r = run({ 'd.svg': svg(['2. Old floor covering', 'AU: home before 1990']) }, [R('d.svg', ['asbestos', 'assess before lifting'])]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /missing "assess before lifting"/);
});

test('planted fault: a term only in <title>/<desc> does not count as shown', () => {
  assert.doesNotMatch(svgVisibleText(svg(['x'])), /asbestos|peaking/);
  const r = run({ 'd.svg': svg(['Result A']) }, [R('d.svg', ['peaking'])]);
  assert.equal(r.code, 1, r.out);
});

test('planted fault: quiz explanation without the peaking check (round-2 finding 2) fails', () => {
  const rule = R('q.json', ['expansion gaps', 'peaking'], { quizQuestion: 'Held two visits' });
  assert.equal(run({ 'q.json': quiz('Dry, held dry and still distorted means permanent set.') }, [rule]).code, 1);
  assert.equal(run({ 'q.json': quiz('With the expansion gaps open it is set; closed could be peaking.') }, [rule]).code, 0);
});

test('a rule it cannot read is exit 2, never a pass', () => {
  assert.equal(run({}, [R('missing.md', ['x'])]).code, 2);
  assert.equal(run({ 'q.json': quiz('peaking') }, [R('q.json', ['peaking'], { quizQuestion: 'no such question' })]).code, 2);
  assert.equal(run({}, []).code, 2);
  assert.equal(run({ 'a.md': 'x' }, [R('a.md', [])]).code, 2);
});

test('checkRules matches across line breaks and case', () => {
  const { findings, errors } = checkRules([R('a.md', ['Expansion Gaps'])], () => 'check the expansion\n  gaps first');
  assert.deepEqual([findings, errors], [[], []]);
});

test('--course checks only that course: a fault in another course is ignored, its own fault is caught', () => {
  const files = { 'a.md': 'nothing', 'b.md': 'has the term' };
  const rules = [{ ...R('a.md', ['term']), course: 'other' }, { ...R('b.md', ['term']), course: 'mine' }];
  assert.equal(run(files, rules).code, 1);
  assert.equal(run(files, rules, ['--course', 'mine']).code, 0);
  assert.equal(run(files, rules, ['--course', 'other']).code, 1);
  const none = run(files, rules, ['--course', 'no-rules-course']);
  assert.equal(none.code, 0, none.out);
  assert.match(none.out, /no rules for no-rules-course/);
});

test('planted fault: superseded wording still on a field card (fire #1515 round 1) fails', () => {
  const rule = R('card.md', ['one of several permitted controls'], { forbidden: ['RCD protection required for plug-in tools in damp conditions'] });
  const old = run({ 'card.md': 'NZ: RCD protection required for plug-in tools in damp conditions. One of several permitted controls.' }, [rule]);
  assert.equal(old.code, 1, old.out);
  assert.match(old.out, /FORBIDDEN .*superseded wording present/);
  assert.equal(run({ 'card.md': 'NZ: r 89 lists an RCD as one of several permitted controls.' }, [rule]).code, 0);
});

test('a rule with only forbidden terms is valid; a forbidden term matches across line breaks and case', () => {
  const rule = R('a.md', [], { forbidden: ['Duration stays at 4 hours'] });
  const hit = checkRules([rule], () => 'the **Duration STAYS\n  at 4 hours** (old)');
  assert.deepEqual([hit.findings.length, hit.errors], [1, []]);
  const clean = checkRules([rule], () => 'Duration is 2 hours');
  assert.deepEqual([clean.findings, clean.errors], [[], []]);
});

test('lessonTitle checks one lesson only, with HTML removed; a missing lesson is exit 2', () => {
  const cat = JSON.stringify({ courses: [
    { slug: 'c', modules: [{ lessons: [
      { title: 'One', contentBody: '<p>Preserve the site until an inspector&nbsp;gives permission.</p>' },
      { title: 'Two', contentBody: '<p>Every claim is tied to a public source.</p>' },
    ] }] },
    { slug: 'other', modules: [{ lessons: [{ title: 'One', contentBody: 'nothing' }] }] },
  ] });
  const ok = R('cat.json', ['inspector gives permission'], { lessonTitle: 'One', forbidden: ['Every claim is tied'] });
  assert.equal(run({ 'cat.json': cat }, [ok]).code, 0);
  const bad = R('cat.json', [], { lessonTitle: 'Two', forbidden: ['Every claim is tied'] });
  assert.equal(run({ 'cat.json': cat }, [bad]).code, 1);
  assert.equal(run({ 'cat.json': cat }, [R('cat.json', ['x'], { lessonTitle: 'Missing' })]).code, 2);
});
