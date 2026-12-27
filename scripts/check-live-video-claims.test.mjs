// Proves the video claims guard can fail. Run: npm run test:video-claims
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { videoKey } from '../src/lib/video/video-key.mjs';
import { findVideoUrls, isWellFormed, ledgerProblems, liveProblems, main } from './check-live-video-claims.mjs';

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

test('a partial review must say what was looked at', () => {
  assert.deepEqual(ledgerProblems({ videos: [entry({ evidence: 'captions only' })] }, [], NOW), []);
  assert.match(ledgerProblems({ videos: [entry({ evidence: ' ' })] }, [], NOW)[0], /evidence/);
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
    ['carsi.com.au/d', 'h.example/b', 'h.example/c', 'res.cloudinary.com/x/a', 'youtube:abcdefghijk']);
});

test('a video file keeps its key through versions and transformations, but not on another host or account', () => {
  const key = videoKey(`${HOST}/v1/a.mp4`);
  assert.equal(videoKey(`${HOST}/q_auto,w_640/v9/folder/a.webm?x=1`), key);
  assert.notEqual(videoKey('https://res.cloudinary.com/other/video/upload/v1/a.mp4'), key);
  assert.notEqual(videoKey('https://example.org/a.mp4'), key);
});

// One way of writing each kind of link, and every way a page can escape it.
const LINKS = {
  'v first': (id) => `https://www.youtube.com/watch?v=${id}&app=desktop`,
  'v last': (id) => `https://www.youtube.com/watch?app=desktop&v=${id}`,
  'v in the middle': (id) => `https://m.youtube.com/watch?app=desktop&v=${id}&t=3s`,
  'embed': (id) => `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
  'short link': (id) => `https://youtu.be/${id}?t=3`,
  'shorts': (id) => `https://www.youtube.com/shorts/${id}`,
  'live': (id) => `https://www.youtube.com/live/${id}`,
};
const WRITTEN = {
  'plain': (url) => `<a href="${url}">x</a>`,
  'HTML entity': (url) => `<a href="${url.replaceAll('&', '&amp;')}">x</a>`,
  'numeric entity': (url) => `<a href="${url.replaceAll('&', '&#38;')}">x</a>`,
  'hex entity': (url) => `<a href="${url.replaceAll('&', '&#x26;')}">x</a>`,
  'double-escaped entity': (url) => `<a href="${url.replaceAll('&', '&amp;amp;')}">x</a>`,
  'JSON-LD': (url) => `<script type="application/ld+json">${JSON.stringify({ url }).replaceAll('/', '\\/')}</script>`,
  'Next.js data': (url) =>
    `<script>self.__next_f.push([1,${JSON.stringify(JSON.stringify({ url }).replaceAll('&', '\\u0026').replaceAll('=', '\\u003d'))}])</script>`,
  'in a list': (url) => `<div data-videos='https://youtu.be/ivoWtiCSDx8,${url}'></div>`,
};
const WITHHELD = '2Q2ZKFMMMKc';
const CLEAR = 'ivoWtiCSDx8';
const UNKNOWN = 'abcdefghijk';

/** Run the real daily check against a one-page site, with a clear video always on the page. */
async function runLive(t, body, extraPages = {}) {
  const pages = {
    '/sitemap.xml': '<urlset><url><loc>https://site.test/courses/x</loc></url></urlset>',
    '/courses/x': `<iframe src="https://www.youtube-nocookie.com/embed/${CLEAR}"></iframe>${body}`,
    ...extraPages,
  };
  const lines = [];
  t.mock.method(globalThis, 'fetch', async (url) => new Response(pages[new URL(url).pathname]));
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', (line) => lines.push(line));
  try {
    const code = await main(['--live', 'https://site.test']);
    return { code, errors: lines.join('\n') };
  } finally {
    t.mock.restoreAll();
  }
}

test('the planted videos are what the live test says they are', () => {
  const verdict = (id) => ledger.videos.find((v) => v.urls.some((u) => videoKey(u) === `youtube:${id}`))?.verdict;
  assert.deepEqual([verdict(WITHHELD), verdict(CLEAR), verdict(UNKNOWN)], ['withheld', 'clear', undefined]);
});

test('the daily check fails on a bad link however it is written, beside a clear video', async (t) => {
  for (const [form, link] of Object.entries(LINKS)) {
    for (const [escape, write] of Object.entries(WRITTEN)) {
      const name = `${form}, ${escape}`;
      const withheld = await runLive(t, write(link(WITHHELD)));
      assert.equal(withheld.code, 1, `${name}: withheld`);
      assert.match(withheld.errors, /WITHHELD video is live/, name);
      const unknown = await runLive(t, write(link(UNKNOWN)));
      assert.equal(unknown.code, 1, `${name}: not reviewed`);
      assert.match(unknown.errors, /NOT REVIEWED/, name);
      assert.deepEqual(await runLive(t, write(link(CLEAR))), { code: 0, errors: '' }, `${name}: clear`);
    }
  }
});

test('the daily check fails on an unreviewed Vimeo video, and ignores links to a channel', async (t) => {
  assert.equal((await runLive(t, '<iframe src="https://player.vimeo.com/video/123456789?h=a"></iframe>')).code, 1);
  assert.equal((await runLive(t, '<a href="https://www.youtube.com/@carsi">x</a><a href="https://vimeo.com/carsi">x</a>')).code, 0);
});

test('no link in a list hides another, whichever comes first', async (t) => {
  const file = 'https://example.org/new.mp4';
  for (const [form, link] of Object.entries(LINKS)) {
    for (const separator of [',', ';', '|', ', ']) {
      for (const list of [[link(WITHHELD), link(CLEAR)], [link(CLEAR), link(WITHHELD)]]) {
        const { code, errors } = await runLive(t, `<div data-videos="${list.join(separator)}"></div>`);
        assert.equal(code, 1, `${form}, ${separator}`);
        assert.match(errors, new RegExp(`WITHHELD.*${WITHHELD}`), `${form}, ${separator}`);
      }
      for (const list of [[link(CLEAR), file], [file, link(CLEAR)], [link(CLEAR), '/videos/new one.mp4'.replace(' ', '%20')]]) {
        const { errors } = await runLive(t, `<div data-videos="${list.join(separator)}"></div>`);
        assert.match(errors, /NOT REVIEWED.*new/, `${form}, ${separator}, file`);
      }
    }
  }
});

test('a link that names two videos is never clear', async (t) => {
  for (const [first, second] of [[WITHHELD, CLEAR], [CLEAR, WITHHELD]]) {
    for (const link of [`watch?v=${first}&v=${second}`, `watch?v=${first}&amp;v=${second}`, `embed/${first}?v=${second}`]) {
      assert.equal((await runLive(t, `<a href="https://www.youtube.com/${link}">x</a>`)).code, 1, link);
    }
  }
});

test('a child sitemap that is not a whole sitemap stops the check', async (t) => {
  const index = {
    '/sitemap.xml':
      '<sitemapindex><sitemap><loc>https://site.test/a.xml</loc></sitemap><sitemap><loc>https://site.test/b.xml</loc></sitemap></sitemapindex>',
    '/a.xml': '<urlset><url><loc>https://site.test/courses/x</loc></url></urlset>',
  };
  for (const bad of [
    '<!doctype html><title>Back soon</title>',
    '',
    '<urlset><url><loc>https://site.test/courses/y',
    '<urlset><url><loc>https://site.test/courses/x</loc></url>',
    '<urlset><url><loc>https://site.test/courses/y</url></urlset>',
    '<urlset><url><lo</urlset>',
    '<urlset></urlset>',
    '<urlset><url><loc>https://site.test/courses/x</loc></url><ur><loc>https://site.test/courses/y</urlset>',
    '<urlset><url><loc>https://site.test/courses/x</loc></url><ur><loc>https://site.test/courses/y</loc></ur></urlset>',
    '<urlset><url><loc>https://site.test/courses/x</loc></url></urlset><urlset>',
    '<urlset><url><loc>https://site.test/courses/x</loc></url>< <url></urlset>',
  ]) {
    await assert.rejects(
      runLive(t, '', { ...index, '/b.xml': bad }),
      /not a whole sitemap: https:\/\/site\.test\/b\.xml/,
      bad
    );
  }
  assert.equal((await runLive(t, '', { ...index, '/b.xml': index['/a.xml'] })).code, 0);
});

test('every way of cutting or damaging a real sitemap is caught', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<!-- courses -->
<url><loc>https://site.test/courses/x?a=1&amp;b=2</loc><image:image><image:loc>https://site.test/a.webp</image:loc></image:image><lastmod>2026-12-27</lastmod></url>
</urlset>
`;
  const ok = (text) => isWellFormed(text, ['urlset', 'sitemapindex']);
  assert.equal(ok(xml), true);
  for (let cut = 0; cut < xml.trimEnd().length; cut += 1) assert.equal(ok(xml.slice(0, cut)), false, `cut at ${cut}`);
  for (const [tag] of xml.matchAll(/<\/?(?:url|loc|image|lastmod)[^>]*>/g)) assert.equal(ok(xml.replace(tag, '')), false, `without ${tag}`);
});
