// Guard test (GP-853, queue job 02, 22/12/2026): no course may carry a signed or expiring
// intro captions link, or a signed intro video link.
//
// 26 courses carried a signed HeyGen .srt captions link (Expires= 23/07/2026, one 21/10/2026),
// in the seed catalogue and in the intro-video results map that
// scripts/apply-intro-video-urls.ts copies into the seed. Signed links expire, so the
// catalogue pointed at files that no longer open. The player has no captions track today;
// a future captions file belongs in the repo (for example a WebVTT file under
// public/courses/<slug>/), not on a vendor's temporary link.
//
// It scans the seed catalogue, every draft catalogue under data/courses/, and the results map.
// The WHS Fundamentals course is left out here because draft PR #1539 owns its entry and
// guards it in scripts/check-intro-signed-captions.test.mjs.
//
// Run: node --test scripts/check-intro-captions-sweep.test.mjs (part of npm run test:seed-guards).
// CARSI_CAPTIONS_ROOT points the test at another copy of the data (used to prove it is red on main).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.CARSI_CAPTIONS_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');

// Owned by draft PR #1539. Remove this exemption once that PR is merged.
export const EXEMPT_SLUGS = new Set(['whs-fundamentals-for-restoration-and-cleaning-professionals']);

const CAPTION_FIELDS = ['introCaptionsUrl', 'captionsUrl'];
const VIDEO_FIELDS = ['introVideoUrl', 'url'];

// Query parameters that mark a signed or time-limited link: CloudFront, AWS S3 SigV4,
// Google Cloud Storage, Azure SAS. Any HeyGen-hosted file counts too: HeyGen serves renders
// and captions only on temporary links.
const SIGNED_PARAMS = [
  /[?&]Expires=/i,
  /[?&]Signature=/i,
  /[?&]Key-Pair-Id=/i,
  /[?&]X-Amz-(Signature|Expires|Credential)=/i,
  /[?&]X-Goog-(Signature|Expires)=/i,
  /[?&]GoogleAccessId=/i,
  /[?&]se=\d{4}-/i,
  /[?&]sig=/i,
];

export function isSignedOrExpiring(url) {
  if (typeof url !== 'string' || url === '') return false;
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === 'heygen.ai' || host.endsWith('.heygen.ai') || host.endsWith('.heygen.com')) return true;
  return SIGNED_PARAMS.some((re) => re.test(url));
}

function coursesOf(json) {
  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.courses)) return json.courses;
  return null;
}

function draftCatalogues(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...draftCatalogues(p));
    else if (name === 'courses-catalog.json') out.push(p);
  }
  return out;
}

/** One problem string per signed link on a non-exempt course. Never prints the link itself. */
export function problemsForEntry(slug, where, fields) {
  const problems = [];
  if (EXEMPT_SLUGS.has(slug)) return problems;
  for (const [field, value] of Object.entries(fields)) {
    if (!isSignedOrExpiring(value)) continue;
    const kind = CAPTION_FIELDS.includes(field) ? 'signed captions link' : 'signed intro video link';
    problems.push(`${where}: ${slug} ${field} is a ${kind} (${String(value).split('?')[0].slice(-40)})`);
  }
  return problems;
}

function catalogueProblems(file) {
  const courses = coursesOf(JSON.parse(readFileSync(file, 'utf8')));
  assert.ok(courses, `${relative(root, file)}: no course list found`);
  const problems = [];
  for (const c of courses) {
    const meta = c.meta || {};
    const fields = {};
    for (const f of CAPTION_FIELDS) if (f in meta) fields[`meta.${f}`] = meta[f];
    for (const f of VIDEO_FIELDS) if (f in meta) fields[`meta.${f}`] = meta[f];
    if ('introVideoUrl' in c) fields.introVideoUrl = c.introVideoUrl;
    // Classify by the bare field name.
    const named = {};
    for (const [k, v] of Object.entries(fields)) named[k.replace(/^meta\./, '')] = v;
    problems.push(...problemsForEntry(c.slug, relative(root, file), named));
  }
  return { count: courses.length, problems };
}

test('detector flags signed links and accepts permanent ones (positive control)', () => {
  assert.equal(isSignedOrExpiring('https://files2.heygen.ai/x/subtitles_1.srt'), true);
  assert.equal(isSignedOrExpiring('https://cdn.example.com/a.srt?Expires=1784794471&Signature=abc'), true);
  assert.equal(isSignedOrExpiring('https://b.s3.amazonaws.com/a.vtt?X-Amz-Signature=abc&X-Amz-Expires=60'), true);
  assert.equal(isSignedOrExpiring('https://a.blob.core.windows.net/c/a.vtt?se=2026-07-23T00:00Z&sig=abc'), true);
  assert.equal(
    isSignedOrExpiring('https://res.cloudinary.com/dmaulkthb/video/upload/v1784189671/carsi/course-intro/x.mp4'),
    false,
  );
  assert.equal(isSignedOrExpiring('/courses/x/intro.vtt'), false);
  const p = problemsForEntry('some-course', 'seed', { captionsUrl: 'https://files2.heygen.ai/a.srt?Expires=1' });
  assert.equal(p.length, 1);
  assert.match(p[0], /signed captions link/);
  assert.doesNotMatch(p[0], /Expires=/, 'a problem line must not print the signed query string');
});

test('only the WHS course (owned by #1539) is exempt', () => {
  assert.deepEqual([...EXEMPT_SLUGS], ['whs-fundamentals-for-restoration-and-cleaning-professionals']);
});

test('seed catalogue carries no signed captions or intro video link', () => {
  const { count, problems } = catalogueProblems(join(root, 'data/seed/courses-catalog.json'));
  assert.ok(count > 0, 'seed catalogue read as empty: a failed read must not pass');
  assert.deepEqual(problems, []);
});

test('draft catalogues carry no signed captions or intro video link', () => {
  const files = draftCatalogues(join(root, 'data/courses'));
  assert.ok(files.length > 0, 'no draft catalogue found under data/courses: a failed read must not pass');
  const problems = files.flatMap((f) => catalogueProblems(f).problems);
  assert.deepEqual(problems, []);
});

test('intro-video results map carries no signed captions or video link', () => {
  const file = join(root, 'data/video/course-intro-video-results.json');
  const json = JSON.parse(readFileSync(file, 'utf8'));
  const results = json && json.results;
  assert.ok(results && Object.keys(results).length > 0, 'results map read as empty: a failed read must not pass');
  const problems = Object.entries(results).flatMap(([slug, r]) =>
    problemsForEntry(slug, 'data/video/course-intro-video-results.json', r || {}),
  );
  assert.deepEqual(problems, []);
});
