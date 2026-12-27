#!/usr/bin/env node
/**
 * Live course video claims guard (licence-critical).
 *
 * A video's words are pixels and sound, so the text guards cannot read them: trailers that predate
 * the approved wording passed every one of them. This guard closes that gap with a ledger:
 * data/video/course-video-claims.json holds the result of looking at and listening to each video.
 *
 *   (no flag)         check the ledger itself. No network.
 *   --live [baseUrl]  also read every page in the public sitemap and fail when one carries a
 *                     video that is withheld, or that has no ledger entry (nobody has reviewed it).
 *
 * To add a video: npm run scan:video-claims -- <file or URL>, look at the frames it writes, read
 * the transcript, then add the entry. The scan is an aid; the review is the evidence.
 *
 * Exit 0 clean and at least one video checked; 1 a finding; 2 could not check.
 */
import { readFile } from 'node:fs/promises';
import { decodeEscapes, videoKey } from '../src/lib/video/video-key.mjs';
import { isEntryPoint } from './lib/is-entry-point.mjs';

// Every address ends where the next one starts, so in a list no link can hide another.
const HOST = String.raw`(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com)\/`;
const NEXT = String.raw`(?!https?:|(?:[\w-]+\.)*${HOST})`;
const CHAR = String.raw`(?:${NEXT}[^"'\s<>\\)])`;
const FILE = new RegExp(String.raw`(?:https?:\/\/|\/)${CHAR}+?\.(?:mp4|m4v|webm|m3u8|mov)\b`, 'gi');
const HOSTED = new RegExp(String.raw`${HOST}(?:${NEXT}[^\s"'<>\\])*`, 'gi');

/**
 * Every video address anywhere in a page, including inside JSON-LD and Next.js data. Whole
 * addresses are taken and videoKey decides what each one is, so the order of a link's parameters
 * or the way it was escaped cannot hide it.
 */
export function findVideoUrls(html, page) {
  const text = decodeEscapes(html);
  const urls = new Set();
  for (const m of text.matchAll(FILE)) urls.add(new URL(m[0], page).href);
  for (const [address] of text.matchAll(HOSTED)) {
    if (/^(?:youtube|vimeo):/.test(videoKey(address))) urls.add(`https://${address}`);
  }
  return [...urls];
}

/** Problems in the ledger itself, judged against the approvals registry on `now`. */
export function ledgerProblems(ledger, approvals, now = new Date()) {
  if (!Array.isArray(ledger?.videos) || ledger.videos.length === 0) return ['the ledger lists no videos'];
  const problems = [];
  const seen = new Map();
  for (const video of ledger.videos) {
    const name = video.slug ?? '(no slug)';
    if (!video.slug || !Array.isArray(video.urls) || video.urls.length === 0) {
      problems.push(`${name}: needs a slug and at least one URL`);
      continue;
    }
    if (!['clear', 'withheld'].includes(video.verdict)) problems.push(`${name}: verdict must be clear or withheld`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(video.reviewedAt ?? '')) problems.push(`${name}: reviewedAt must be YYYY-MM-DD`);
    if (![null, 'on screen', 'in speech'].includes(video.saysAccredited)) {
      problems.push(`${name}: saysAccredited must be null, "on screen" or "in speech"`);
    }
    if (video.cecHoursShown !== null && !(video.cecHoursShown > 0)) {
      problems.push(`${name}: cecHoursShown must be null or a number above 0`);
    }
    if (video.evidence !== undefined && !(typeof video.evidence === 'string' && video.evidence.trim())) {
      problems.push(`${name}: evidence must say what was looked at`);
    }
    for (const url of video.urls) {
      const key = videoKey(url);
      if (!key) problems.push(`${name}: cannot identify the video in ${url}`);
      else if (seen.has(key)) problems.push(`${name}: ${url} is already listed under ${seen.get(key)}`);
      else seen.set(key, name);
    }
    if (video.verdict !== 'clear') continue;
    if (video.saysAccredited) problems.push(`${name}: says "accredited", so it cannot be clear`);
    if (video.cecHoursShown != null) {
      const entry = approvals.find((a) => a.slug === video.slug && a.status === 'approved');
      const current = entry && now.getTime() < Date.parse(entry.expiresAt ?? '');
      if (!current || entry.approvedHours !== video.cecHoursShown) {
        problems.push(
          `${name}: shows ${video.cecHoursShown} CEC, but the registry has ${current ? entry.approvedHours : 'no approval in force'}`
        );
      }
    }
  }
  return problems;
}

/** Problems on live pages. `found` maps a video URL to the pages that carry it. */
export function liveProblems(found, ledger) {
  const verdicts = new Map(ledger.videos.flatMap((v) => v.urls.map((url) => [videoKey(url), v.verdict])));
  const problems = [];
  for (const [url, pages] of found) {
    const verdict = verdicts.get(videoKey(url));
    if (verdict === 'withheld') problems.push(`WITHHELD video is live: ${url} on ${[...pages].join(', ')}`);
    else if (!verdict) problems.push(`NOT REVIEWED: ${url} on ${[...pages].join(', ')}`);
  }
  return problems;
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.text();
}

/** One root element with an allowed name, and every tag inside it closed in order. */
export function isWellFormed(xml, roots) {
  const body = xml.replace(/^\uFEFF?\s*<\?xml\b[^>]*\?>/, '').replace(/<\?xml-stylesheet\b[^>]*\?>|<!--[^]*?-->/g, '').trim();
  const open = [];
  let end = 0;
  for (const tag of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g)) {
    const [text, closing, name, , selfClosing] = tag;
    if (body.slice(end, tag.index).includes('<')) return false;
    if (open.length === 0 && (tag.index !== 0 || closing || !roots.includes(name))) return false;
    if (closing) {
      if (open.pop() !== name) return false;
    } else if (!selfClosing) open.push(name);
    end = tag.index + text.length;
  }
  return end > 0 && open.length === 0 && end === body.length;
}

async function collectLive(base) {
  const pages = new Set();
  const visited = new Set();
  const readSitemap = async (url) => {
    if (visited.has(url)) return;
    visited.add(url);
    const xml = await fetchText(url);
    const locations = [...xml.matchAll(/<loc\b[^>]*>\s*([^<]+?)\s*<\/loc>/gi)].map(
      (m) => new URL(m[1].replace(/&amp;/g, '&'), url).href
    );
    // A maintenance page can answer 200, and a response can be damaged. Either would skip pages.
    const entries = (xml.match(/<(?:url|sitemap)[\s>]/g) ?? []).length;
    if (!isWellFormed(xml, ['urlset', 'sitemapindex']) || entries === 0 || locations.length !== entries) {
      throw new Error(`not a whole sitemap: ${url}`);
    }
    if (/<sitemapindex\b/i.test(xml)) for (const location of locations) await readSitemap(location);
    else for (const location of locations) if (new URL(location).origin === base.origin) pages.add(location);
  };
  await readSitemap(new URL('/sitemap.xml', base).href);
  const found = new Map();
  const queue = [...pages];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let page = queue.shift(); page; page = queue.shift()) {
        for (const url of findVideoUrls(await fetchText(page), page)) {
          if (!found.has(url)) found.set(url, new Set());
          found.get(url).add(page);
        }
      }
    })
  );
  return { pages: pages.size, found };
}

export async function main(args = process.argv.slice(2)) {
  const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
  const ledger = await read('../data/video/course-video-claims.json');
  const { approvals } = await read('../data/seed/cec-approvals.json');
  const problems = ledgerProblems(ledger, approvals);
  console.log(`Ledger: ${ledger.videos?.length ?? 0} videos`);
  if (args[0] === '--live') {
    const { pages, found } = await collectLive(new URL(args[1] ?? 'https://carsi.com.au'));
    console.log(`Live: ${new Set([...found.keys()].map(videoKey)).size} videos on ${pages} pages`);
    if (found.size === 0) {
      console.error('COULD NOT CHECK: no videos found on the live site; an empty run is never a pass');
      return 2;
    }
    problems.push(...liveProblems(found, ledger));
  } else if (args.length) {
    console.error('Usage: check-live-video-claims.mjs [--live [baseUrl]]');
    return 2;
  }
  for (const problem of problems) console.error(`FAIL ${problem}`);
  if (problems.length === 0) console.log('PASS');
  return problems.length ? 1 : 0;
}

if (isEntryPoint(import.meta.url)) {
  main().then(
    (code) => { process.exitCode = code; },
    (error) => {
      console.error(`COULD NOT CHECK: ${error.message}`);
      process.exitCode = 2;
    }
  );
}
