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
import { getCurrentCecApproval } from '@/lib/seed/cec-approvals';
import { videoKey } from './video-key.mjs';

export type VideoReview = { slug: string; verdict: string; cecHoursShown: number | null };

const reviews = new Map<string, VideoReview>(
  ledgerJson.videos.flatMap((video) => video.urls.map((url) => [videoKey(url), video] as const))
);

/**
 * Cleared, and any credit number it shows is still the approved one. An approval can lapse after
 * the review, and the video must then stop showing without waiting for a release.
 */
export function isReviewInForce(review: VideoReview | undefined, now: Date = new Date()): boolean {
  if (review?.verdict !== 'clear') return false;
  if (review.cecHoursShown === null) return true;
  return getCurrentCecApproval(review.slug, now)?.approvedHours === review.cecHoursShown;
}

export function isClearedCourseVideo(url: string): boolean {
  return isReviewInForce(reviews.get(videoKey(url)));
}
