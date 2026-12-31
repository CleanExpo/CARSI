#!/usr/bin/env node
/**
 * Non-vacuity proof for the CEC course brand guard (scripts/check-cec-course-brand.mjs).
 *
 * Every control runs against the REAL repository inputs, cloned and planted, so a guard that
 * scans nothing, the wrong slugs or the wrong files fails here. Controls:
 *   - each CCW brand form (CCW, Carpet Cleaners Warehouse, ccwonline.com.au, the CCW Shopify asset
 *     path, a CCW logo file, a full CCW product name) planted into an approved course is flagged;
 *   - each surface (lesson, quiz seed by courseSlug and by file name, course card, intro brief,
 *     public course file) is reached;
 *   - the CCW-branded ccw-carsi-truckmount-operations course (not CEC-approved) passes, and is
 *     shown to really carry the brand, so its pass is not a blind spot;
 *   - an empty registry, an empty product list or an approved course missing from the catalogue
 *     fails closed;
 *   - CI runs the guard and this self-test.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { APPROVED_OR_RUNNING, ORIGINAL_APPROVED } from '../src/test-utils/cec-register.mjs';
import { brandHits, cecCourses, evaluate, loadRepoInputs } from './check-cec-course-brand.mjs';

const real = loadRepoInputs(process.cwd());
const clone = () => structuredClone(real);

function findJson(inputs, path) {
  const file = inputs.jsonFiles.find((f) => f.path === path);
  assert.ok(file, `${path} should be loaded`);
  return file.data;
}

function catalogueCourse(inputs, slug) {
  const course = findJson(inputs, 'data/seed/courses-catalog.json').courses.find((c) => c.slug === slug);
  assert.ok(course, `${slug} should be in the catalogue`);
  return course;
}

function firstLesson(course) {
  const lesson = course.modules.flatMap((m) => m.lessons ?? [])[0];
  assert.ok(lesson, `${course.slug} should have a lesson`);
  return lesson;
}

/** An approved course that has every kind of surface planted below, whichever is approved today. */
const CARD_SLUG = APPROVED_OR_RUNNING.find(
  (slug) =>
    real.jsonFiles.some((f) => f.path === `data/seo/course-cards/${slug}.json`) &&
    findJson(real, 'data/video/course-intro-video-briefs.json').briefs.some((b) => b.courseSlug === slug) &&
    findJson(real, 'data/video/course-intro-video-results.json').results[slug]
);
assert.ok(CARD_SLUG, 'an approved course with a card, an intro brief and an intro video is needed');

const findingsFor = (inputs, slug) => evaluate(inputs).findings.filter((f) => f.includes(slug));

test('reads the real registry and every approved course (scope floor)', () => {
  assert.deepEqual([...real.approvedSlugs].sort(), APPROVED_OR_RUNNING);
  assert.ok(real.productNames.length >= 200);
  const { surfaces } = evaluate(real);
  const kinds = (pattern) => surfaces.filter((s) => pattern.test(s.where)).length;
  const coursesIn = (pattern) => [...new Set(surfaces.filter((s) => pattern.test(s.where)).map((s) => s.slug))].sort();
  // Distinct courses, not surfaces: another course may link an approved one (pathway nextSteps).
  assert.deepEqual(coursesIn(/courses-catalog\.json/), APPROVED_OR_RUNNING);
  const cards = readdirSync('data/seo/course-cards').map((name) => name.replace(/\.json$/, ''));
  const approvedCards = APPROVED_OR_RUNNING.filter((slug) => cards.includes(slug));
  // A hold changes which cards are checked, never how many the original courses have.
  assert.ok(ORIGINAL_APPROVED.filter((slug) => cards.includes(slug)).length >= 20);
  assert.ok(approvedCards.length > 0);
  assert.deepEqual(coursesIn(/data\/seo\/course-cards\//).filter((slug) => cards.includes(slug)), approvedCards);
  assert.ok(kinds(/course-intro-video-briefs\.json/) >= 1);
  assert.ok(kinds(/course-thumbnail-briefs\.json/) >= 1);
});

test('a course on hold is checked until its approval ends', () => {
  const term = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-07' };
  const approvals = [
    { slug: 'held', status: 'not_submitted', priorPeriods: [term] },
    { slug: 'lapsed', status: 'approved', ...term },
    { slug: 'never', status: 'submitted' },
  ];
  assert.deepEqual(cecCourses(approvals, new Date('2027-01-06T23:59:59.999Z')), ['held', 'lapsed']);
  assert.deepEqual(cecCourses(approvals, new Date('2027-01-07T00:00:00Z')), ['lapsed']);
});

test('a course on hold before its credit starts is already kept free of the brand', () => {
  const period = { approvedHours: 1, approvedAt: '2027-02-01', expiresAt: '2027-03-01', iicrcReference: 'R' };
  const approvals = [{ slug: 'ahead', status: 'not_submitted', priorPeriods: [period] }];
  assert.deepEqual(cecCourses(approvals, new Date('2027-01-06T00:00:00Z')), ['ahead']);
  assert.deepEqual(cecCourses(approvals, new Date('2027-03-01T00:00:00Z')), []);
});

test('the real tree has no CCW brand in any CEC-approved course', () => {
  assert.deepEqual(evaluate(real).findings, []);
});

test('the CCW-branded truckmount course is not approved, carries the brand and passes', () => {
  assert.ok(!real.approvedSlugs.includes('ccw-carsi-truckmount-operations'));
  const course = catalogueCourse(real, 'ccw-carsi-truckmount-operations');
  assert.ok(brandHits(JSON.stringify(course), real.productNames).length > 0);
  assert.deepEqual(findingsFor(real, 'ccw-carsi-truckmount-operations'), []);
});

for (const [form, planted] of [
  ['CCW', 'Ask CCW about the unit.'],
  ['Carpet Cleaners Warehouse', 'Sold by Carpet&nbsp;Cleaners Warehouse.'],
  ['ccwonline.com.au link', '<a href="https://ccwonline.com.au/blogs/news/chemical-dilution-ratio-calculator">tool</a>'],
  ['CCW image asset', '<img src="https://cdn.shopify.com/s/files/1/2179/6391/products/x.jpg">'],
  ['CCW logo file', '<img src="/images/brand/ccw-logo.svg">'],
  ['CCW product name', 'Pre-treat with Thymox 5 ltr first.'],
]) {
  test(`flags ${form} planted into an approved course lesson`, () => {
    const inputs = clone();
    firstLesson(catalogueCourse(inputs, CARD_SLUG)).contentBody += ` ${planted}`;
    assert.ok(findingsFor(inputs, CARD_SLUG).length > 0, `${form} was not flagged`);
  });
}

// Evasions from the Gemini review (review-ccwft-r1-gm): JSON-escaped whitespace and HTML entities,
// plus the same class of trick (zero-width characters, markup, double encoding, fullwidth letters).
for (const [form, planted] of [
  ['CCW split by newlines', 'Ask C\nC\nW about the unit.'],
  ['CCW split by tabs', 'Ask C\tC\tW about the unit.'],
  ['Carpet Cleaners Warehouse split by a newline and a tab', 'Sold by Carpet\nCleaners\tWarehouse.'],
  ['a CCW product name split by a newline', 'Pre-treat with Thymox\n5 ltr first.'],
  ['CCW with a decimal entity', 'Ask &#67;CW about the unit.'],
  ['CCW with a hex entity', 'Ask C&#x43;W about the unit.'],
  ['CCW double-encoded', 'Ask &amp;#67;CW about the unit.'],
  ['a link with named entities', 'Visit ccwonline&period;com&period;au today.'],
  ['a link with numeric entities', 'Visit ccwonline&#46;com&#46;au today.'],
  ['a link percent-encoded', '<a href="https://ccwonline%2Ecom%2Eau/x">tool</a>'],
  ['CCW split by a zero-width space', 'Ask C\u200bCW about the unit.'],
  ['CCW split by markup', 'Ask C<span>C</span>W about the unit.'],
  ['CCW in fullwidth letters', 'Ask \uff23\uff23\uff37 about the unit.'],
  ['CCW as percent-encoded UTF-8 fullwidth letters', 'Ask %EF%BC%A3%EF%BC%A3%EF%BC%B7 about the unit.'],
  ['CCW mixing a percent-encoded fullwidth letter and plain letters', 'Ask %EF%BC%A3CW about the unit.'],
  // Review r3: close the classes (format characters, unknown entities, dot look-alikes, separators).
  ['a link with ideographic full stops', '<a href="https://ccwonline\u3002com\u3002au">tool</a>'],
  ['a link with fullwidth and halfwidth full stops', 'Visit ccwonline\uff0ecom\uff61au today.'],
  ['a link with leader and small full stops', 'Visit ccwonline\u2024com\ufe52au today.'],
  ['CCW split by left-to-right and right-to-left marks', 'Ask C\u200eC\u200fW about the unit.'],
  ['CCW split by &lrm; and &rlm; entities', 'Ask C&lrm;C&rlm;W about the unit.'],
  ['CCW written as an unknown entity', 'Ask &CCW; about the unit.'],
  ['Carpet Cleaners Warehouse joined by hyphens', '<img src="/images/carpet-cleaners-warehouse.png">'],
  ['Carpet Cleaners Warehouse joined by underscores and slashes', 'See carpet_cleaners/warehouse for stock.'],
  ['a link with hyphens between the domain parts', 'Visit ccwonline-com-au today.'],
  ['every r3 evasion combined', 'Ask C&lrm;C\u200fW at ccwonline\u3002com&period;au or carpet-cleaners&shy-warehouse.'],
  // Review r4 (threat model: accidental branding): separators, joined product names, legacy
  // entities and control characters.
  ['a CCW logo file named with an underscore', '<img src="/images/ccw_logo.png">'],
  ['a CCW asset named with a digit', '<img src="/images/ccw2.png">'],
  ['a CCW product name written without spaces', 'Pre-treat with Thymox5ltr first.'],
  ['a CCW product name with its hyphen dropped', 'Fit the Hydro filter with sock.'],
  ['CCW with a numeric entity and no semicolon', 'Ask &#67CW about the unit.'],
  ['CCW split by a legacy entity with no semicolon', 'Ask C&shyCW about the unit.'],
  ['Carpet Cleaners Warehouse joined by &nbsp with no semicolon', 'Sold by Carpet&nbspCleaners&nbspWarehouse.'],
  ['CCW split by a null character', 'Ask C\u0000CW about the unit.'],
  ['CCW split by other C0 control characters', 'Ask C\u0007C\u001fW about the unit.'],
]) {
  test(`flags ${form} planted into an approved course lesson`, () => {
    const inputs = clone();
    firstLesson(catalogueCourse(inputs, CARD_SLUG)).contentBody += ` ${planted}`;
    assert.ok(findingsFor(inputs, CARD_SLUG).length > 0, `${form} was not flagged`);
  });
}

test('flags a CCW link in a quiz seed keyed by courseSlug, and in one keyed only by file name', () => {
  for (const file of [
    { path: 'data/seed/assessment-drafts/x.quizzes.json', data: { courseSlug: CARD_SLUG, quizzes: [] } },
    { path: `data/seed/${CARD_SLUG}-quiz.json`, data: { quizzes: [] } },
  ]) {
    const inputs = clone();
    file.data.quizzes.push({ questions: [{ question: 'See https://ccwonline.com.au for stock.' }] });
    inputs.jsonFiles.push(file);
    assert.ok(findingsFor(inputs, CARD_SLUG).length > 0, `${file.path} was not reached`);
  }
});

test('flags a CCW link planted into the approved course card', () => {
  const inputs = clone();
  findJson(inputs, `data/seo/course-cards/${CARD_SLUG}.json`).metaDescription += ' https://ccwonline.com.au';
  assert.ok(findingsFor(inputs, CARD_SLUG).length > 0);
});

test('flags a CCW link planted into the approved course intro video brief', () => {
  const inputs = clone();
  const briefs = findJson(inputs, 'data/video/course-intro-video-briefs.json').briefs;
  const brief = briefs.find((b) => b.courseSlug === CARD_SLUG);
  assert.ok(brief, 'intro brief should exist');
  brief.script += ' Grab the chemicals from ccwonline.com.au.';
  assert.ok(findingsFor(inputs, CARD_SLUG).length > 0);
});

test('flags a CCW link in a media record keyed by the approved slug (intro video results)', () => {
  const inputs = clone();
  const results = findJson(inputs, 'data/video/course-intro-video-results.json').results;
  assert.ok(results[CARD_SLUG], 'intro video result should exist');
  results[CARD_SLUG].note = 'Footage supplied by ccwonline.com.au';
  assert.ok(findingsFor(inputs, CARD_SLUG).length > 0);
});

test('the CLI exits non-zero on a planted hit and zero on a clean copy', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cec-course-brand-'));
  try {
    for (const file of ['data/seed/cec-approvals.json', 'data/seed/ccw-products.json', 'data/seed/courses-catalog.json']) {
      mkdirSync(join(dir, dirname(file)), { recursive: true });
      cpSync(file, join(dir, file));
    }
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const cli = () => spawnSync(process.execPath, [join(process.cwd(), 'scripts/check-cec-course-brand.mjs')], { cwd: dir, encoding: 'utf8' });
    const clean = cli();
    assert.equal(clean.status, 0, clean.stderr);
    const catalogue = JSON.parse(readFileSync(join(dir, 'data/seed/courses-catalog.json'), 'utf8'));
    firstLesson(catalogue.courses.find((c) => c.slug === CARD_SLUG)).contentBody += ' Order from CCW.';
    writeFileSync(join(dir, 'data/seed/courses-catalog.json'), JSON.stringify(catalogue));
    const planted = cli();
    assert.equal(planted.status, 1);
    assert.match(planted.stderr, new RegExp(`${CARD_SLUG}: data/seed/courses-catalog\\.json .* contains CCW`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('flags a CCW logo in a public course file for an approved slug', () => {
  const inputs = clone();
  inputs.publicFiles.push({ path: `public/courses/${CARD_SLUG}/course-pack.html`, text: '<p>Partner: CCW</p>' });
  assert.ok(findingsFor(inputs, CARD_SLUG).length > 0);
});

test('does not flag plain words that merely contain the letters', () => {
  assert.deepEqual(brandHits('Clockwise accw, ccwide and the Thymox story', real.productNames), []);
  assert.deepEqual(brandHits('Section C. Clean water, a&b, 50&#37; and C W ratios', real.productNames), []);
  assert.deepEqual(brandHits('Mix at 100% concentrate, 5%EF dilution, %E2%82 broken and 50%', real.productNames), []);
  assert.deepEqual(brandHits('Carpet cleaning, cleaners and the warehouse sell online.com.au stock \u3002 &frac12; &zz;', real.productNames), []);
  assert.deepEqual(brandHits('Use 1ccwide2, accw_x, the Thymox story, a 5 ltr jug and AC&ampDC wiring', real.productNames), []);
});

test('fails closed when the registry, products or an approved catalogue entry are missing', () => {
  assert.ok(evaluate({ ...clone(), approvedSlugs: [] }).findings.some((f) => /registry/i.test(f)));
  assert.ok(evaluate({ ...clone(), productNames: [] }).findings.some((f) => /product/i.test(f)));
  const inputs = clone();
  const catalogue = findJson(inputs, 'data/seed/courses-catalog.json');
  catalogue.courses = catalogue.courses.filter((c) => c.slug !== CARD_SLUG);
  assert.ok(evaluate(inputs).findings.some((f) => f.includes(CARD_SLUG) && /catalogue/i.test(f)));
});

test('CI runs the guard and this self-test', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(pkg.scripts['check:cec-course-brand'], 'node scripts/check-cec-course-brand.mjs');
  assert.equal(pkg.scripts['test:cec-course-brand'], 'node scripts/check-cec-course-brand.test.mjs');
  assert.match(ci, /run: npm run check:cec-course-brand\n/);
  assert.match(ci, /run: npm run test:cec-course-brand\n/);
});
