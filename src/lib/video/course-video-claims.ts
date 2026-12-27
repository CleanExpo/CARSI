/**
 * Which course videos may be shown to the public (licence-critical).
 *
 * The words inside a video are pixels and sound, so no text scan of the repo or the database can
 * see them. Trailers rendered in July 2026 predate the approved wording
 * (src/lib/iicrc/approved-wording.ts), and nothing noticed.
 *
 * `data/video/course-video-claims.json` records what a review of each video found. A public page
 * gets a course video only when that review marked it `clear`. One that is `withheld`, or that
 * nobody has reviewed yet, is left out whatever URL the database holds, and the course page shows
 * the course picture. Clearing or withdrawing a video needs a release, not a database change.
 * `scripts/check-live-video-claims.mjs` checks the live pages daily.
 */
import ledgerJson from '../../../data/video/course-video-claims.json';
import { videoKey } from './video-key.mjs';

const clear = new Set(
  ledgerJson.videos
    .filter((video) => video.verdict === 'clear')
    .flatMap((video) => video.urls.map(videoKey))
);

export function isClearedCourseVideo(url: string): boolean {
  return clear.has(videoKey(url));
}
