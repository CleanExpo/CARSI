/**
 * Which course videos may be shown to the public (licence-critical).
 *
 * The words inside a video are pixels and sound, so no text scan of the repo or the database can
 * see them. Trailers rendered in July 2026 predate the approved wording
 * (src/lib/iicrc/approved-wording.ts), and nothing noticed.
 *
 * `data/video/course-video-claims.json` records what a review of each video found. A video marked
 * `withheld` is never returned to a public page, whatever URL the database still holds, so
 * withdrawing one needs a release and not a database change. The course page falls back to the
 * course picture. `scripts/check-live-video-claims.mjs` fails daily if a live page carries a
 * video that is withheld or that nobody has reviewed.
 */
import ledgerJson from '../../../data/video/course-video-claims.json';

/**
 * The part of a video URL that identifies the recording: a YouTube id, or the file name without
 * its extension. Host, version, transformation and query differences do not hide a withheld video.
 * Keep in step with `videoKey` in scripts/check-live-video-claims.mjs (a test compares them).
 */
export function videoKey(url: string): string {
  const value = url.trim();
  const youtube = value.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i
  );
  if (youtube) return `youtube:${youtube[1]}`;
  const file = value.split(/[?#]/)[0].split('/').pop() ?? '';
  return file.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
}

const withheld = new Set(
  ledgerJson.videos
    .filter((video) => video.verdict === 'withheld')
    .flatMap((video) => video.urls.map(videoKey))
);

export function isWithheldCourseVideo(url: string): boolean {
  return withheld.has(videoKey(url));
}
