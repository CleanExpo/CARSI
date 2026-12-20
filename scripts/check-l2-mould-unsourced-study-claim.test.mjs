// Guard (GP-853): Level 2 Mould Remediation must not state the Perth homes / Adelaide office
// buildings mould findings without naming the studies. Primary sources:
//   Taylor M, Gaskin S, Bentham R, Pisaniello D (2014). Airborne fungal profiles in office
//   buildings in metropolitan Adelaide, South Australia. Indoor and Built Environment 23(7):
//   1002-1011. doi:10.1177/1420326X13499172
//   Cheong CD, Neumeister-Kemp HG, Dingle PW, Hardy GStJ (2004). Intervention study of airborne
//   fungal spora in homes with portable HEPA filtration units. J Environ Monit 6(11):866-873.
//   doi:10.1039/b408135h
// Every string in the course (seed catalogue, assessment and quiz seeds, field tools) that
// mentions either study must name its author and year in the same string.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SLUG = 'level-2-mould-remediation-30ee3492';
const ROOT = fileURLToPath(new URL('..', import.meta.url));

const STUDIES = [
  { name: 'Adelaide office buildings', mention: /adelaide office|office buildings? (in|of) adelaide/i, cite: /Taylor[^.<]{0,40}2014/ },
  { name: 'Perth homes', mention: /perth homes|homes (in|of) perth|perth study of homes/i, cite: /Cheong[^.<]{0,40}2004/ },
];

function* strings(value) {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const v of value) yield* strings(v);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) yield* strings(v);
}

function courseTexts() {
  const out = [];
  const catalog = JSON.parse(readFileSync(join(ROOT, 'data/seed/courses-catalog.json'), 'utf8'));
  const courses = findCourses(catalog);
  assert.ok(courses.length > 0, `course ${SLUG} not found in data/seed/courses-catalog.json`);
  for (const c of courses) for (const s of strings(c)) out.push(['seed catalogue', s]);
  for (const rel of [
    `data/seed/${SLUG}-assessment.json`,
    `data/seed/${SLUG}-quiz.json`,
    'data/seed/assessment-drafts/level-2-mould-remediation.quizzes.json',
  ]) {
    const p = join(ROOT, rel);
    if (existsSync(p)) for (const s of strings(JSON.parse(readFileSync(p, 'utf8')))) out.push([rel, s]);
  }
  const tools = join(ROOT, 'public/courses', SLUG, 'field-tools');
  assert.ok(existsSync(tools), 'field-tools folder missing');
  for (const f of readdirSync(tools)) out.push([`field-tools/${f}`, readFileSync(join(tools, f), 'utf8')]);
  return out;
}

function findCourses(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => findCourses(n, acc));
  else if (node && typeof node === 'object') {
    if (node.slug === SLUG) acc.push(node);
    else Object.values(node).forEach((n) => findCourses(n, acc));
  }
  return acc;
}

test('Level 2 Mould: study claims name their source', () => {
  const texts = courseTexts();
  const problems = [];
  let mentions = 0;
  for (const [where, s] of texts) {
    for (const st of STUDIES) {
      if (st.mention.test(s)) {
        mentions += 1;
        if (!st.cite.test(s)) problems.push(`${where}: "${st.name}" study claim without its named source`);
      }
    }
  }
  assert.deepEqual(problems, []);
  // positive control: the lesson still teaches the finding (removing it silently is not the fix chosen)
  assert.ok(mentions >= 2, `expected both study mentions in the course, found ${mentions}`);
});
