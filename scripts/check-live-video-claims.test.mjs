// Proves the video claims guard can fail. Run: npm run test:video-claims
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { findVideoUrls, ledgerProblems, liveProblems, videoKey } from './check-live-video-claims.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const ledger = read('../data/video/course-video-claims.json');
const { approvals } = read('../data/seed/cec-approvals.json');
const NOW = new Date('2026-12-27T00:00:00Z');
const HOST = 'https://res.cloudinary.com/x/video/upload';
const entry = (over) => ({
  slug: 'a-course', urls: [`${HOST}/v1/a.mp4`], verdict: 'clear', reviewedAt: '2026-12-27',
  saysAccredited: null, cecHoursShown: null, ...over,
});
const approval = { slug: 'a-course', status: 'approved', approvedHours: 1, expiresAt: '2027-01-18' };

test('the committed ledger is valid', () => {
  assert.deepEqual(ledgerProblems(ledger, approvals, NOW), []);
});

test('every GP-671 trailer, voiced and silent, is withheld', () => {
  const withheld = new Set(ledger.videos.filter((v) => v.verdict === 'withheld').flatMap((v) => v.urls.map(videoKey)));
  const { trailers } = read('../data/video/gp671-voiced-trailers.json');
  assert.equal(trailers.length, 50);
  for (const t of trailers) {
    assert.ok(withheld.has(videoKey(t.voicedUrl)), `${t.slug} voiced`);
    assert.ok(withheld.has(videoKey(t.silentUrl)), `${t.slug} silent`);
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
  assert.match(ledgerProblems(shows(2), [approval], NOW)[0], /shows 2 CEC/);
  assert.match(ledgerProblems(shows(1), [], NOW)[0], /no approval in force/);
  assert.match(ledgerProblems(shows(1), [approval], new Date('2027-01-18T00:00:00Z'))[0], /no approval in force/);
});

test('an entry that leaves out a finding is a problem', () => {
  const { saysAccredited, ...withoutWording } = entry();
  assert.equal(saysAccredited, null);
  assert.match(ledgerProblems({ videos: [withoutWording] }, [], NOW)[0], /saysAccredited/);
  assert.match(ledgerProblems({ videos: [entry({ cecHoursShown: undefined })] }, [], NOW)[0], /cecHoursShown/);
});

test('one video cannot have two entries', () => {
  assert.match(ledgerProblems({ videos: [entry(), entry({ slug: 'b' })] }, [], NOW)[0], /already listed/);
});

test('live: withheld and unreviewed videos fail, reviewed clear ones pass', () => {
  const books = { videos: [entry(), entry({ slug: 'b', urls: [`${HOST}/v1/b.mp4`], verdict: 'withheld' })] };
  const live = (url) => liveProblems(new Map([[url, new Set(['/p'])]]), books);
  assert.deepEqual(live(`${HOST}/v1/a.mp4`), []);
  assert.match(live(`${HOST}/q_auto/v9/b.mp4`)[0], /WITHHELD/);
  assert.match(live(`${HOST}/v1/new.mp4`)[0], /NOT REVIEWED/);
});

test('videos are found in tags, JSON-LD, Next.js data and YouTube embeds', () => {
  const html = `<video src="${HOST}/v1/a.mp4"></video><script>{"u":"https:\\/\\/h.example\\/b.mp4"}</script>
    <script>"https:\\u002F\\u002Fh.example\\u002Fc.webm"</script>
    <iframe src="https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0"></iframe><video src="/videos/d.mp4"></video>`;
  assert.deepEqual(findVideoUrls(html, 'https://carsi.com.au/courses/x').map(videoKey).sort(),
    ['a', 'b', 'c', 'd', 'youtube:abcdefghijk']);
});
