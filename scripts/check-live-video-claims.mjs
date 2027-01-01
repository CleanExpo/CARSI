#!/usr/bin/env node
/**
 * Course video claims check (licence-critical).
 *
 * A video's words are pixels and sound, so the text guards cannot read them: trailers that predate
 * the approved wording passed every one of them. data/video/course-video-claims.json holds the
 * result of looking at and listening to each video, and the site shows a course video only when
 * its exact address is listed there as clear (src/lib/video/cleared-course-video.mjs).
 *
 *   (no flag)         check the ledger itself. No network.
 *   --live [baseUrl]  also ask the public course API which video each published course shows, and
 *                     fail on any this ledger does not clear. It reads that one field, not page
 *                     text: the site is kept safe by the allow-list, and this confirms that the
 *                     release now live applies it.
 *
 * To add a video: npm run scan:video-claims -- <file or URL>, look at the frames it writes, read
 * the transcript, then add the entry. The scan is an aid; the review is the evidence.
 *
 * Exit 0 clean and at least one video checked; 1 a finding; 2 could not check.
 */
import { readFile } from 'node:fs/promises';
import { clearedVideoUrl, isReviewInForce } from '../src/lib/video/cleared-course-video.mjs';
import { isCalendarDate, slugKey } from '../src/lib/seed/cec-windows.mjs';
import { isEntryPoint } from './lib/is-entry-point.mjs';
import { readInOneDay } from './lib/read-in-one-day.mjs';

// The only two forms the course page plays. One plain form each, so an address names one video.
const YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
const FILE = /^https:\/\/res\.cloudinary\.com\/dmaulkthb\/video\/upload\/v\d+\/(?:[\w-]+\/)*([\w-]+)\.mp4$/;

/** Problems in the ledger itself, judged against the approvals registry on `now`. */
export function ledgerProblems(ledger, approvals, now = new Date()) {
  if (!Array.isArray(ledger?.videos) || ledger.videos.length === 0) return ['the ledger lists no videos'];
  const problems = [];
  const seen = new Map();
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  for (const video of ledger.videos) {
    const name = isText(video?.slug) ? video.slug : '(no slug)';
    if (!isText(video?.slug) || !Array.isArray(video.urls) || video.urls.length === 0 || !video.urls.every((url) => typeof url === 'string')) {
      problems.push(`${name}: needs a slug and at least one URL`);
      continue;
    }
    if (!['clear', 'withheld'].includes(video.verdict)) problems.push(`${name}: verdict must be clear or withheld`);
    if (!isCalendarDate(video.reviewedAt)) problems.push(`${name}: reviewedAt must be YYYY-MM-DD`);
    if (![null, 'on screen', 'in speech'].includes(video.saysAccredited)) {
      problems.push(`${name}: saysAccredited must be null, "on screen" or "in speech"`);
    }
    if (video.cecHoursShown !== null && !(typeof video.cecHoursShown === 'number' && video.cecHoursShown > 0)) {
      problems.push(`${name}: cecHoursShown must be null or a number above 0`);
    }
    if (video.evidence !== undefined && !(typeof video.evidence === 'string' && video.evidence.trim())) {
      problems.push(`${name}: evidence must say what was looked at`);
    }
    for (const url of video.urls) {
      const recording = (YOUTUBE.exec(url) ?? FILE.exec(url))?.[1];
      if (!recording) problems.push(`${name}: ${url} is not a plain YouTube watch or CARSI Cloudinary .mp4 address`);
      else if (seen.has(recording)) problems.push(`${name}: ${url} is already listed under ${seen.get(recording)}`);
      else seen.set(recording, name);
    }
    if (video.verdict === 'clear' && !isReviewInForce(video, approvals, now)) {
      problems.push(
        video.saysAccredited
          ? `${name}: says "accredited", so it cannot be clear`
          : `${name}: shows ${video.cecHoursShown} CEC, which no approval in force matches`
      );
    }
  }
  return problems;
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

/** The video each published course shows. Throws unless every course gives a definite answer. */
async function collectLive(base) {
  const list = await fetchJson(new URL('/api/lms/courses', base));
  const slugs = Array.isArray(list?.items) ? list.items.map((course) => course?.slug) : [];
  if (slugs.length === 0 || slugs.length !== list.total || !slugs.every((slug) => typeof slug === 'string' && slug)) {
    throw new Error('the course list is empty or incomplete');
  }
  // A course listed twice would stand in for one that was never read.
  if (new Set(slugs.map(slugKey)).size !== slugs.length) throw new Error('the course list repeats a course');
  const shown = [];
  const queue = [...slugs];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const address = new URL(`/api/lms/courses/${encodeURIComponent(slug)}`, base);
        // Judged as at the moment it was read: an approval can end at midnight UTC during the run.
        const { value: course, at } = await readInOneDay(() => fetchJson(address));
        const url = course?.intro_video_url;
        if (course?.slug !== slug || !(url === null || typeof url === 'string')) {
          throw new Error(`no definite video answer for ${slug}`);
        }
        if (url !== null) shown.push({ slug, url, at });
      }
    })
  );
  return { courses: slugs.length, shown };
}

/** The two committed files. A test gives its own, so it does not depend on what they hold today. */
async function committedFiles() {
  const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
  const ledger = await read('../data/video/course-video-claims.json');
  return { ledger, approvals: (await read('../data/seed/cec-approvals.json')).approvals };
}

export async function main(args = process.argv.slice(2), files = undefined) {
  const { ledger, approvals } = files ?? (await committedFiles());
  const problems = ledgerProblems(ledger, approvals);
  console.log(`Ledger: ${ledger.videos?.length ?? 0} videos`);
  if (args[0] === '--live') {
    const { courses, shown } = await collectLive(new URL(args[1] ?? 'https://carsi.com.au'));
    console.log(`Live: ${shown.length} videos on ${courses} courses`);
    if (shown.length === 0) {
      console.error('COULD NOT CHECK: no course shows a video; an empty run is never a pass');
      return 2;
    }
    for (const { slug, url, at } of shown) {
      if (clearedVideoUrl(url, slug, ledger.videos, approvals, at) === url) continue;
      const listed = ledger.videos.some((video) => video.urls.includes(url));
      problems.push(`${listed ? 'WITHHELD' : 'NOT REVIEWED'}: ${slug} shows ${url}`);
    }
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
