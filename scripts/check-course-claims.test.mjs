import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkCourse, isNonClaim } from './check-course-claims.mjs';

const SLUG = 'timber-floor-assessment-restoration';
const LABEL = '<p><em>Where this section names no source, what it says is general trade practice.</em></p>';

function course(body, ledger = []) {
  return {
    slug: 'demo',
    catalog: { courses: [{ slug: 'demo', modules: [{ lessons: [{ title: '1.1 Demo', contentBody: body }] }] }] },
    quiz: null,
    files: {},
    ledger,
  };
}
const primary = (anchors) => ({
  id: 'X-1', status: 'VERIFIED', evidence_grade: 'A1', source_url: 'https://www.legislation.govt.nz/x', anchors,
});

// The lines independent review round 1 named on eacd9121 (GP-853). Each must be red on its own.
const ROUND1_LINES = [
  'Australian mains are 230 V, 50 Hz (AS 60038).',
  'WoodSolutions describes peaking as having the appearance of cupping.',
  'WoodSolutions adds that any gap between the meter and the board gives a lower reading.',
  'WoodSolutions notes that heat or a very dry environment above a floor may cause cupping.',
  'Timber floors are among the highest-value finishes on a water damage job.',
  'When a board has been restrained while swollen, the cells on the restrained face are compressed.',
  'Moisture content is the mass of water in the timber as a percentage of the mass of the oven-dry timber.',
  'Subterranean termites need moisture.',
  "That is a few days' work for one dehumidifier: no reason to rush it.",
  'Use on-tool dust extraction, an H-class or HEPA-filtered vacuum, and respiratory protection.',
];

for (const line of ROUND1_LINES) {
  test(`red on round-1 line: ${line.slice(0, 50)}`, () => {
    const p = checkCourse(course(`<h2>The idea</h2><p>${line}</p>`));
    assert.ok(p.length > 0, `not caught: ${line}`);
  });
}

test('diagram text "Gap under it reads low" with no label line is red', () => {
  const c = course('<h2>The idea</h2><p>Check the meter.</p>');
  c.files['diagrams/tf-4-1.svg'] = '<svg><text>Gap under it reads low</text></svg>';
  assert.ok(checkCourse(c).length > 0);
});

test('a label covers a mechanism, but never a figure or a standard', () => {
  assert.deepEqual(checkCourse(course(`<h2>The idea</h2>${LABEL}<p>Subterranean termites need moisture.</p>`)), []);
  const p = checkCourse(course(`<h2>The idea</h2>${LABEL}<p>Australian mains are 230 V, 50 Hz (AS 60038).</p>`));
  assert.equal(p.length, 1);
});

test('removing the label turns the same lesson red', () => {
  const body = '<h2>The idea</h2><p>Subterranean termites need moisture.</p>';
  assert.equal(checkCourse(course(LABEL.replace('<p>', '<p>') + body)).length, 1); // label before the heading is out of scope
  assert.equal(checkCourse(course(body)).length, 1);
});

test('a figure anchored to a primary row passes; the same anchor on an industry-only row is red', () => {
  const line = 'New Zealand supply is 230 V, 50 Hz (Electricity (Safety) Regulations 2010).';
  assert.deepEqual(checkCourse(course(`<h2>The idea</h2><p>${line}</p>`, [primary([line])])), []);
  const ind = { ...primary([line]), source_url: 'https://www.woodsolutions.com.au/x' };
  assert.ok(checkCourse(course(`<h2>The idea</h2><p>${line}</p>`, [ind])).some((x) => /not primary-sourced/.test(x)));
  const b2 = { ...primary([line]), evidence_grade: 'B2' };
  assert.ok(checkCourse(course(`<h2>The idea</h2><p>${line}</p>`, [b2])).some((x) => /not primary-sourced/.test(x)));
});

test('an anchor that appears on no surface is red', () => {
  const p = checkCourse(course('<h2>The idea</h2><p>Check the meter.</p>', [primary(['This sentence is not in the course.'])]));
  assert.ok(p.some((x) => /anchor not found/.test(x)));
});

test('naming an industry-only body anywhere is red, even in the sources list', () => {
  const p = checkCourse(course('<h3>Sources for this lesson</h3><ul><li>Timber Queensland, Technical Data Sheet 29.</li></ul>'));
  assert.ok(p.some((x) => /industry-only/.test(x)));
});

test('instructions and questions are not claims; an instruction carrying a standard is', () => {
  assert.equal(isNonClaim('Check the expansion gaps at the walls.'), true);
  assert.equal(isNonClaim('What does the reading mean?'), true);
  assert.equal(isNonClaim('Use an H-class vacuum.'), false);
});

test('enrolment: the timber course is enrolled, and an unenrolled slug cannot run (exit 2)', () => {
  const enrolled = JSON.parse(readFileSync('data/course-claims.enrolled.json', 'utf8')).courses;
  assert.ok(enrolled.includes(SLUG));
  const r = spawnSync('node', ['scripts/check-course-claims.mjs', 'not-a-course'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});

test('the timber course as committed passes', () => {
  const r = spawnSync('node', ['scripts/check-course-claims.mjs', SLUG], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout.slice(-2000));
});

// eacd9121 is the local round-1 head (never pushed). Where the object exists the guard must be red on it.
let hasRound1 = true;
try { execFileSync('git', ['cat-file', '-e', 'eacd9121^{commit}'], { stdio: 'ignore' }); } catch { hasRound1 = false; }
test('red on the round-1 course copy (eacd9121)', { skip: hasRound1 ? false : 'eacd9121 not in this clone (local-only commit)' }, () => {
  const r = spawnSync('node', ['scripts/check-course-claims.mjs', SLUG, '--ref', 'eacd9121'], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout.slice(-500));
});
