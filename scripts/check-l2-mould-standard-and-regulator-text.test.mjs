// Guard (GP-853): Level 2 Mould Remediation, two kinds found by independent review.
//
// G1. No IICRC standard text restated. Restating its labels is refused (review brief, Tier 1
//     course content); check:iicrc-scope refuses even the name in this course (GP-748).
//     Fails on: the numbered contamination Conditions, the PRE/PRV labels and their long forms,
//     clause numbers (the section sign), and "paraphrase/applies" notes.
// G2. Regulator rules stated as they stand now, at their primary source.
//     - NSW EPA, "Tracking asbestos waste using the Integrated Waste Tracking Solution": loads of
//       100 kg or more, or 10 square metres or more of asbestos sheeting, are tracked in the IWTS,
//       which replaced WasteLocate for asbestos from 28 February 2024.
//     - EPA Victoria, "Priority waste and waste soil categories" and "A10b - Reportable priority
//       waste (transport) - other": packaged waste asbestos changes hands in Waste Tracker and
//       moves in a vehicle with an A10b registration (a registration, not a permit).
//
// Scope: every string of the course in the seed catalogue, its quiz, assessment and draft quiz
// files, its SEO card, and every text file under public/courses/<slug>/. Files are read from
// disk (not git ls-files), so an untracked file is scanned too. The scan fails if any of these
// is missing or if it read nothing.
// G3. Safety instructions a technician would act on.
//     - Heat: confusion can mean heatstroke, which is a call to 000 at once, never "if symptoms are
//       severe" (healthdirect, "Heatstroke").
//     - Asbestos: the cut-off is a building date before 31 December 2003, the date of the ban
//       (SafeWork NSW, "Asbestos"). "Before 2003" leaves out buildings finished during 2003. The one
//       allowed use is lesson 1.2, which reports what WorkSafe ACT's alert says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SLUG = 'level-2-mould-remediation-30ee3492';
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const STANDARD_TEXT = [
  // Round 2 showed that banning the numbered FORM left the label itself ("the Condition of each area").
  // So the standard's defined TERMS are banned whatever their form. Lower-case everyday "condition"
  // (a lung condition, filter condition) stays allowed.
  { name: 'standard label "Condition" (capitalised, any form)', re: /\bConditions?\b/ },
  { name: 'standard term "contamination condition"', re: /contamination conditions?/i },
  { name: 'standard term "indoor environmental professional" / IEP', re: /indoor environmental professional|\bIEP\b/i },
  { name: 'PRE or PRV label', re: /\bPR[EV]\b/ },
  { name: 'post-remediation evaluation/verification label', re: /post-remediation (evaluation|verification)/i },
  { name: 'clause number (section sign)', re: /§/ },
  { name: 'standard clause citation', re: /S5[02]0:\d{4}\s*(§|\d)/ },
  // a disclaimer ("no standard text reproduced or paraphrased") is allowed; a claim to paraphrase/apply is not
  { name: 'paraphrase note', re: /paraphrases?\s*\/\s*appl|paraphrases ANSI|applies ANSI\/IICRC/i },
  { name: 'standard term "normal fungal ecology"', re: /normal fungal ecology/i },
];

const OLD_REGULATOR_TEXT = [
  { name: 'WasteLocate (replaced by IWTS for asbestos, 28/02/2024)', re: /WasteLocate/i },
  { name: 'Victorian asbestos "transport permit" (A10b is a registration)', re: /EPA transport permit/i },  { name: 'WES->WEL rename written as still ahead (in effect 1 December 2026, Safe Work Australia)', re: /are renamed workplace exposure limits/i },
  { name: 'unconfirmed Tasmanian approval date for the biological hazards code', re: /Tasmania approved it from 27 May 2026/i },
  { name: 'Code 10-business-day report rule without its denied/part-paid context (Code paras 82, 161)', re: /a customer can ask the insurer for copies of expert and service supplier reports/i },
  { name: 'unnamed plasterboard weight', re: /(^|[^-])\bPlasterboard at 10 mm weighs about 7 kg/ },
];

function* strings(value) {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const v of value) yield* strings(v);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) yield* strings(v);
}

function findCourses(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => findCourses(n, acc));
  else if (node && typeof node === 'object') {
    if (node.slug === SLUG) acc.push(node);
    else Object.values(node).forEach((n) => findCourses(n, acc));
  }
  return acc;
}

function walk(dir, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(md|svg|json|html|txt)$/i.test(f)) acc.push(p);
  }
  return acc;
}

export function courseTexts(root = ROOT) {
  const out = [];
  const catalog = JSON.parse(readFileSync(join(root, 'data/seed/courses-catalog.json'), 'utf8'));
  const courses = findCourses(catalog);
  assert.ok(courses.length > 0, `course ${SLUG} not found in data/seed/courses-catalog.json`);
  for (const c of courses) for (const s of strings(c)) out.push(['seed catalogue', s]);
  for (const rel of [
    `data/seed/${SLUG}-assessment.json`,
    `data/seed/${SLUG}-quiz.json`,
    'data/seed/assessment-drafts/level-2-mould-remediation.quizzes.json',
    `data/seo/course-cards/${SLUG}.json`,
  ]) {
    const p = join(root, rel);
    assert.ok(existsSync(p), `${rel} missing`);
    for (const s of strings(JSON.parse(readFileSync(p, 'utf8')))) out.push([rel, s]);
  }
  const pub = join(root, 'public/courses', SLUG);
  assert.ok(existsSync(pub), `public/courses/${SLUG} missing`);
  const files = walk(pub);
  assert.ok(files.length >= 17, `expected at least the 17 field tools under public/courses/${SLUG}, found ${files.length}`);
  for (const p of files) out.push([p.slice(root.length), readFileSync(p, 'utf8')]);
  return out;
}

function lessonBody(title) {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'data/seed/courses-catalog.json'), 'utf8'));
  for (const c of findCourses(catalog))
    for (const m of c.modules ?? []) for (const l of m.lessons ?? []) if (l.title?.startsWith(title)) return l.contentBody ?? '';
  return '';
}

test('Level 2 Mould G1: no IICRC standard labels, clause numbers or paraphrase notes', () => {
  const texts = courseTexts();
  assert.ok(texts.length > 100, `scanned only ${texts.length} strings`);
  const problems = [];
  for (const [where, s] of texts)
    for (const k of STANDARD_TEXT) {
      const m = s.match(k.re);
      if (m) problems.push(`${where}: ${k.name}: "...${s.slice(Math.max(0, m.index - 50), m.index + 60)}..."`);
    }
  assert.deepEqual(problems, []);
});

test('Level 2 Mould G2: waste-tracking rules as the regulators state them now', () => {
  const problems = [];
  for (const [where, s] of courseTexts())
    for (const k of OLD_REGULATOR_TEXT) if (k.re.test(s)) problems.push(`${where}: ${k.name}`);
  assert.deepEqual(problems, []);
  // positive control: lesson 5.1 still teaches both state rules, with their sources named
  const l51 = lessonBody('5.1');
  assert.ok(l51.length > 1000, 'lesson 5.1 not found');
  assert.match(l51, /Integrated Waste Tracking Solution/);
  assert.match(l51, /100 kg/);
  assert.match(l51, /10 m²/);
  assert.match(l51, /NSW EPA/);
  assert.match(l51, /Waste Tracker/);
  assert.match(l51, /A10b/);
  assert.match(l51, /EPA Victoria/);
  // the other rules this kind table corrected, each with its source named
  assert.match(lessonBody('1.3'), /regulation 250/);
  assert.match(lessonBody('2.3'), /paragraph 82[\s\S]*paragraph 161/);
  assert.match(lessonBody('2.3'), /Aquachek/);
});

test('Level 2 Mould: the self-check and the independent check are still taught', () => {
  // positive control: removing the standard labels must not remove the teaching
  const l52 = lessonBody('5.2');
  assert.ok(l52.length > 3000, 'lesson 5.2 not found or cut down');
  assert.match(l52, /independent/i);
  assert.match(l52, /your crew's own check/);
  assert.match(l52, /pass criteria/);
  // this course is not CEC-approved, so it may not name the IICRC or its standards at all (check:iicrc-scope, GP-748)
  assert.doesNotMatch(l52, /IICRC|S520/);
});

test('Level 2 Mould G3: heatstroke and asbestos-date instructions are the safe ones', () => {
  const problems = [];
  for (const [where, s] of courseTexts()) {
    if (/call 000 if symptoms are severe/i.test(s)) problems.push(`${where}: 000 made conditional on severity`);
    const rest = s.replace(/any property built before 2003 must be assumed to have asbestos/g, '');
    const m = rest.match(/before 2003/i);
    if (m) problems.push(`${where}: "before 2003": "...${rest.slice(Math.max(0, m.index - 50), m.index + 40)}..."`);
  }
  assert.deepEqual(problems, []);
  // positive controls: the correct instructions are taught, not just the wrong ones removed
  assert.match(lessonBody('3.4'), /heatstroke[\s\S]{0,120}call 000 immediately/);
  assert.match(lessonBody('1.1'), /before 31 December 2003/);
  assert.match(lessonBody('1.3'), /before 31 December 2003/);
  const quiz = readFileSync(join(ROOT, `data/seed/${SLUG}-quiz.json`), 'utf8');
  assert.match(quiz, /heatstroke[\s\S]{0,120}call 000 immediately/);
});
