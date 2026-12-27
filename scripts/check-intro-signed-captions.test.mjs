// Guard test for the WHS Fundamentals intro (GP-853, 21/12/2026).
//
// whs-fundamentals-for-restoration-and-cleaning-professionals carried a signed HeyGen captions
// link (files2.heygen.ai ...srt?Expires=1784804150&Signature=...) that expired on 23 July 2026,
// and a July 2026 intro render that narrates an Australia-only course after the course was
// converted to Australia and New Zealand (02/11/2026). Both were unlinked; see
// meta.introVideoUnlinked on the course.
//
// This test fails when a guarded course carries, in the seed catalogue, any course draft
// catalogue or the intro-video results map that scripts/apply-intro-video-urls.ts reads:
//   - a signed or expiring intro or captions link (one that stops working when its signature
//     expires), or
//   - the retired intro render, or
//   - no intro link and no meta.introVideoUnlinked marker in a catalogue.
// Captions must be a file committed to the repository or a permanent URL, never a signed
// vendor link. Other courses carry the same kind of link; they are listed in the PR that added
// this file and are out of its scope. Add a slug to GUARDED_SLUGS once its links are fixed.
//
// Run: node --test scripts/check-intro-signed-captions.test.mjs (part of npm run test:seed-guards).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const GUARDED_SLUGS = ['whs-fundamentals-for-restoration-and-cleaning-professionals'];

// Renders retired for a guarded course. A new render needs a new URL.
export const RETIRED_INTRO_URLS = new Set([
  'https://res.cloudinary.com/dmaulkthb/video/upload/v1784199351/carsi/course-intro/6e8dd42d-c006-45c7-a247-edc92c134c7a.mp4',
]);

const CATALOGUE_FIELDS = ['introVideoUrl', 'introCaptionsUrl', 'introThumbnailUrl'];
const RESULTS_FIELDS = ['url', 'captionsUrl', 'thumbnailUrl'];

// Query parameters that make a link expire: CloudFront, S3 (SigV4 and SigV2), GCS, Azure SAS.
const SIGNED_PARAMS = [
  'expires',
  'signature',
  'key-pair-id',
  'policy',
  'x-amz-expires',
  'x-amz-signature',
  'x-amz-credential',
  'awsaccesskeyid',
  'x-goog-expires',
  'x-goog-signature',
  'se',
  'sig',
];
// HeyGen temporary render output is deleted even without a signature.
const TEMPORARY_HOSTS = [/(^|\.)heygen\.ai$/i];

/** Returns why a link is signed or temporary, or null when it is a permanent link. */
export function signedReason(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null; // a repository path such as /courses/<slug>/intro.vtt
  }
  const params = [...url.searchParams.keys()].map((k) => k.toLowerCase());
  const hit = params.find((k) => SIGNED_PARAMS.includes(k));
  if (hit) return `signed link (query parameter ${hit})`;
  if (TEMPORARY_HOSTS.some((re) => re.test(url.hostname))) return `temporary vendor host ${url.hostname}`;
  return null;
}

function checkValue(problems, label, slug, where, value) {
  if (typeof value !== 'string' || value === '') return false;
  const reason = signedReason(value);
  if (reason) problems.push(`${label}: ${slug} ${where} is a ${reason}: ${value.slice(0, 120)}`);
  if (RETIRED_INTRO_URLS.has(value)) problems.push(`${label}: ${slug} ${where} is a retired intro render: ${value}`);
  return true;
}

function coursesOf(json) {
  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.courses)) return json.courses;
  return [];
}

/** Problems in a catalogue (seed or draft) for the guarded courses. */
export function findCatalogueProblems(json, label) {
  const problems = [];
  for (const course of coursesOf(json)) {
    if (!course || !GUARDED_SLUGS.includes(course.slug)) continue;
    const meta = course.meta ?? {};
    let carriesUrl = false;
    for (const [where, obj] of [['meta', meta], ['course', course]]) {
      for (const field of CATALOGUE_FIELDS) {
        if (checkValue(problems, label, course.slug, `${where}.${field}`, obj[field]) && field === 'introVideoUrl') {
          carriesUrl = true;
        }
      }
    }
    if (!carriesUrl && typeof meta.introVideoUnlinked !== 'string') {
      problems.push(`${label}: ${course.slug} has no intro video and no meta.introVideoUnlinked marker`);
    }
  }
  return problems;
}

/** Problems in the intro-video results map for the guarded courses. */
export function findResultsProblems(json, label) {
  const problems = [];
  const results = (json && json.results) || {};
  for (const slug of GUARDED_SLUGS) {
    const entry = results[slug];
    if (!entry) continue;
    for (const field of RESULTS_FIELDS) checkValue(problems, label, slug, field, entry[field]);
  }
  return problems;
}

function catalogueFiles() {
  const files = [join(root, 'data/seed/courses-catalog.json')];
  const coursesDir = join(root, 'data/courses');
  for (const slug of readdirSync(coursesDir)) {
    let entries;
    try {
      entries = readdirSync(join(coursesDir, slug), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const file = join(coursesDir, slug, entry.name, 'courses-catalog.json');
      if (existsSync(file)) files.push(file);
    }
  }
  return files;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

test('the seed catalogue holds every guarded course (positive control)', () => {
  const slugs = new Set(coursesOf(readJson(join(root, 'data/seed/courses-catalog.json'))).map((c) => c.slug));
  for (const slug of GUARDED_SLUGS) assert.ok(slugs.has(slug), `seed is missing ${slug}`);
});

test('no guarded course carries a signed, expiring or retired intro link in any catalogue', () => {
  const problems = [];
  for (const file of catalogueFiles()) problems.push(...findCatalogueProblems(readJson(file), relative(root, file)));
  assert.deepEqual(problems, []);
});

test('the intro-video results map holds no signed, expiring or retired link for a guarded course', () => {
  const file = join(root, 'data/video/course-intro-video-results.json');
  assert.deepEqual(findResultsProblems(readJson(file), relative(root, file)), []);
});

test('the check fires on the expired HeyGen captions link, a signed link and the retired render', () => {
  const slug = GUARDED_SLUGS[0];
  const heygen =
    'https://files2.heygen.ai/aws_pacific/avatar_tmp/x/subtitles_y.srt?Expires=1784804150&Signature=abc&Key-Pair-Id=K';
  const s3 = 'https://bucket.s3.amazonaws.com/c.vtt?X-Amz-Expires=600&X-Amz-Signature=abc';
  const retired = [...RETIRED_INTRO_URLS][0];
  for (const where of ['meta', 'course']) {
    for (const [field, value] of [
      ['introCaptionsUrl', heygen],
      ['introCaptionsUrl', s3],
      ['introVideoUrl', retired],
    ]) {
      const course = { slug, meta: { introVideoUnlinked: 'x' } };
      (where === 'meta' ? course.meta : course)[field] = value;
      assert.equal(findCatalogueProblems({ courses: [course] }, 'f').length, 1, `${where}.${field} ${value} not caught`);
    }
  }
  assert.equal(findResultsProblems({ results: { [slug]: { captionsUrl: heygen } } }, 'f').length, 1);
  assert.equal(findResultsProblems({ results: { [slug]: { url: retired } } }, 'f').length, 1);
});

test('the check accepts a committed captions file and ignores other courses', () => {
  const slug = GUARDED_SLUGS[0];
  const ok = {
    slug,
    meta: { introVideoUrl: 'https://res.cloudinary.com/a/video/upload/v2/new.mp4', introCaptionsUrl: `/courses/${slug}/intro.vtt` },
  };
  assert.deepEqual(findCatalogueProblems({ courses: [ok] }, 'f'), []);
  assert.equal(findCatalogueProblems({ courses: [{ slug, meta: {} }] }, 'f').length, 1, 'missing marker not caught');
  assert.deepEqual(
    findCatalogueProblems({ courses: [{ slug: 'carpet-cleaning-fundamentals', meta: { introCaptionsUrl: 'https://files2.heygen.ai/a.srt?Expires=1' } }] }, 'f'),
    [],
  );
});
