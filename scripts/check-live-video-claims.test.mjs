// Proves the video claims guard can fail. Run: npm run test:video-claims
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ledgerProblems, main } from './check-live-video-claims.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const ledger = read('../data/video/course-video-claims.json');
const { approvals } = read('../data/seed/cec-approvals.json');
const NOW = new Date('2026-12-27T00:00:00Z');
const HOST = 'https://res.cloudinary.com/dmaulkthb/video/upload';
const entry = (over) => ({
  slug: 'a-course', urls: [`${HOST}/v1/a.mp4`], verdict: 'clear', reviewedAt: '2026-12-27',
  saysAccredited: null, cecHoursShown: null, ...over,
});
const approval = {
  slug: 'a-course', status: 'approved', approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18',
};

test('the committed ledger is valid', () => {
  assert.deepEqual(ledgerProblems(ledger, approvals, NOW), []);
});

test('every GP-671 trailer, voiced and silent, is withheld', () => {
  const withheld = new Set(ledger.videos.filter((v) => v.verdict === 'withheld').flatMap((v) => v.urls));
  const { trailers } = read('../data/video/gp671-voiced-trailers.json');
  assert.equal(trailers.length, 50);
  for (const t of trailers) {
    assert.ok(withheld.has(t.voicedUrl), `${t.slug} voiced`);
    assert.ok(withheld.has(t.silentUrl), `${t.slug} silent`);
  }
});

test('an empty ledger is a problem, not a pass', () => {
  assert.equal(ledgerProblems({ videos: [] }, approvals, NOW).length, 1);
});

test('a video that says accredited cannot be clear', () => {
  assert.match(ledgerProblems({ videos: [entry({ saysAccredited: 'on screen' })] }, [], NOW)[0], /accredited/);
});

test('a credit number must match an approval that is in force', () => {
  const shows = (n) => ({ videos: [entry({ cecHoursShown: n })] });
  assert.deepEqual(ledgerProblems(shows(1), [approval], NOW), []);
  assert.match(ledgerProblems(shows(2), [approval], NOW)[0], /shows 2 CEC, which no approval in force/);
  assert.match(ledgerProblems(shows(1), [], NOW)[0], /no approval in force/);
  assert.match(ledgerProblems(shows(1), [approval], new Date('2027-01-18T00:00:00Z'))[0], /no approval in force/);
  assert.match(ledgerProblems(shows(1), [approval], new Date('2024-01-17T00:00:00Z'))[0], /no approval in force/);
});

test('an entry that leaves out a finding is a problem', () => {
  const { saysAccredited, ...withoutWording } = entry();
  assert.equal(saysAccredited, null);
  assert.match(ledgerProblems({ videos: [withoutWording] }, [], NOW)[0], /saysAccredited/);
  assert.match(ledgerProblems({ videos: [entry({ cecHoursShown: undefined })] }, [], NOW)[0], /cecHoursShown/);
});

test('a partial review must say what was looked at', () => {
  assert.deepEqual(ledgerProblems({ videos: [entry({ evidence: 'captions only' })] }, [], NOW), []);
  assert.match(ledgerProblems({ videos: [entry({ evidence: ' ' })] }, [], NOW)[0], /evidence/);
});

test('a review in the wrong shape is a problem, not a crash', () => {
  for (const wrong of [
    null, {}, entry({ slug: 7 }), entry({ urls: [null] }), entry({ urls: 'x' }),
    entry({ reviewedAt: '2026-02-30' }), entry({ cecHoursShown: [1] }), entry({ cecHoursShown: '1' }),
  ]) assert.ok(ledgerProblems({ videos: [wrong] }, [approval], NOW).length > 0, JSON.stringify(wrong));
});

test('one video cannot have two entries', () => {
  assert.match(ledgerProblems({ videos: [entry(), entry({ slug: 'b' })] }, [], NOW)[0], /already listed/);
});

test('one recording cannot have two entries, whatever version of it is listed', () => {
  const again = entry({ slug: 'b', urls: [`${HOST}/v9/folder/a.mp4`] });
  assert.match(ledgerProblems({ videos: [entry(), again] }, [], NOW)[0], /already listed/);
});

test('an address that could name more than one video, or that the page cannot play, is refused', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=ivoWtiCSDx8&v=2Q2ZKFMMMKc',
    'https://www.youtube.com/watch?v=ivoWtiCSDx8&playlist=2Q2ZKFMMMKc',
    'https://www.youtube.com/embed/ivoWtiCSDx8',
    'https://youtu.be/ivoWtiCSDx8',
    'https://res.cloudinary.com/other/video/upload/v1/a.mp4',
    `${HOST}/v1/a`,
    'trailer.mp4',
    ' ',
  ]) assert.match(ledgerProblems({ videos: [entry({ urls: [url] })] }, [], NOW)[0], /is not a plain/, url);
});

const WITHHELD = 'https://www.youtube.com/watch?v=2Q2ZKFMMMKc';
const CLEAR = 'https://www.youtube.com/watch?v=ivoWtiCSDx8';

/** Run the real daily check against a site whose courses show these videos. */
async function runLive(t, videos, change = {}, files = undefined, onRead = () => {}) {
  const pages = {
    '/api/lms/courses': { items: Object.keys(videos).map((slug) => ({ slug })), total: Object.keys(videos).length },
    ...Object.fromEntries(
      Object.entries(videos).map(([slug, url]) => [`/api/lms/courses/${slug}`, { slug, intro_video_url: url }])
    ),
    ...change,
  };
  const lines = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { pathname } = new URL(url);
    const page = pages[pathname];
    if (pathname !== '/api/lms/courses') onRead();
    if (page === undefined) return new Response('', { status: 404 });
    return typeof page === 'string' ? new Response(page) : Response.json(page);
  });
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', (line) => lines.push(line));
  try {
    const code = await main(['--live', 'https://site.test'], files);
    return { code, errors: lines.join('\n') };
  } finally {
    t.mock.restoreAll();
  }
}

test('live: cleared videos and courses without one pass', async (t) => {
  assert.deepEqual(await runLive(t, { a: CLEAR, b: null }), { code: 0, errors: '' });
});

test('live: anything not exactly cleared fails, beside a clear video', async (t) => {
  const withheld = await runLive(t, { a: CLEAR, b: WITHHELD });
  assert.equal(withheld.code, 1);
  assert.match(withheld.errors, /WITHHELD: b shows/);
  for (const url of [
    'https://www.youtube.com/watch?v=abcdefghijk',
    'https://www.youtube.com/watch?origin=https://carsi.com.au&v=2Q2ZKFMMMKc',
    'https://www.youtube.com/embed/ivoWtiCSDx8?playlist=2Q2ZKFMMMKc',
    `${CLEAR},${WITHHELD}`,
    `${CLEAR} `,
    'trailer.mp4',
    '/videos/new trailer.mp4',
    '',
  ]) {
    const { code, errors } = await runLive(t, { a: CLEAR, b: url });
    assert.equal(code, 1, url);
    assert.match(errors, /NOT REVIEWED: b shows/, url);
  }
});

test('live: a run that could not see every course is not a pass', async (t) => {
  assert.equal((await runLive(t, { a: null, b: null })).code, 2);
  for (const [name, change] of Object.entries({
    'empty list': { '/api/lms/courses': { items: [], total: 0 } },
    'short list': { '/api/lms/courses': { items: [{ slug: 'a' }], total: 2 } },
    'a course listed twice': { '/api/lms/courses': { items: [{ slug: 'a' }, { slug: 'a' }], total: 2 } },
    'list entry without a slug': { '/api/lms/courses': { items: [{ slug: 'a' }, {}], total: 2 } },
    'list is a web page': { '/api/lms/courses': '<!doctype html><title>Back soon</title>' },
    'course missing': { '/api/lms/courses/b': undefined },
    'course is a web page': { '/api/lms/courses/b': '<!doctype html><title>Back soon</title>' },
    'course without the video field': { '/api/lms/courses/b': { slug: 'b' } },
    'a different course': { '/api/lms/courses/b': { slug: 'c', intro_video_url: null } },
    'video in an unknown shape': { '/api/lms/courses/b': { slug: 'b', intro_video_url: [WITHHELD] } },
  })) await assert.rejects(runLive(t, { a: CLEAR, b: null }, change), undefined, name);
});

test('live: a video with a credit number is allowed only on the course it was cleared for', async (t) => {
  // Its own review and approval, so that this runs whatever the committed ledger holds today.
  const files = { ledger: { videos: [entry({ urls: [CLEAR], cecHoursShown: 1 })] }, approvals: [approval] };
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  assert.equal((await runLive(t, { 'a-course': CLEAR, b: null }, {}, files)).code, 0);
  const reused = await runLive(t, { 'a-course': CLEAR, b: CLEAR }, {}, files);
  assert.equal(reused.code, 1);
  assert.match(reused.errors, /WITHHELD: b shows/);
  assert.doesNotMatch(reused.errors, /a-course shows/);
});

test('live: an approval that ends while a course is being read', async (t) => {
  const files = { ledger: { videos: [entry({ urls: [CLEAR], cecHoursShown: 1 })] }, approvals: [approval] };
  // The clock moves past the end during the first `crossings` reads of the course.
  for (const [crossings, start, code] of [[0, 1, 0], [0, 0, 1], [1, 1, 1]]) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-18T00:00:00Z') - start });
    const result = await runLive(t, { 'a-course': CLEAR }, {}, files, () => crossings && t.mock.timers.tick(1));
    assert.equal(result.code, code, `${crossings} ${start}`);
    t.mock.timers.reset();
  }
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-17T23:59:59.999Z') });
  const DAY = 24 * 60 * 60 * 1000;
  await assert.rejects(runLive(t, { 'a-course': CLEAR }, {}, files, () => t.mock.timers.tick(DAY)), /one UTC day/);
});
