/**
 * The one rule for whether a course video may be shown. The site
 * (src/lib/video/course-video-claims.ts) and the daily check
 * (scripts/check-live-video-claims.mjs) both use it.
 *
 * It is an allow-list of exact addresses. Nothing here reads or interprets a link, so a new,
 * misspelt, shortened or decorated address is simply not on the list and is not shown.
 *
 * @typedef {{ slug: string, urls: string[], verdict: string, saysAccredited: string | null, cecHoursShown: number | null }} VideoReview
 * @typedef {import('../seed/cec-windows.mjs').Entry & { slug: string }} Approval
 */
import { cecHoursOn, slugKey } from '../seed/cec-windows.mjs';

/**
 * Cleared, and any credit number it shows is still the approved one. An approval can lapse after
 * the review, and the video must then stop showing without waiting for a release.
 *
 * @param {VideoReview} review
 * @param {readonly Approval[]} approvals
 * @param {Date} [now]
 */
export function isReviewInForce(review, approvals, now = new Date()) {
  if (review.verdict !== 'clear' || review.saysAccredited !== null) return false;
  if (review.cecHoursShown === null) return true;
  return cecHoursOn(approvals, review.slug, now) === review.cecHoursShown;
}

/**
 * The address to show on one course, or null. Every review that lists it must be in force. A video
 * that shows a credit number was cleared for the course it was made for, so it shows on no other:
 * the number would be read as that course's own.
 *
 * @param {unknown} stored
 * @param {string} course The slug of the course whose page would show it.
 * @param {readonly VideoReview[]} reviews
 * @param {readonly Approval[]} approvals
 * @param {Date} [now]
 * @returns {string | null}
 */
export function clearedVideoUrl(stored, course, reviews, approvals, now = new Date()) {
  if (typeof stored !== 'string') return null;
  const url = stored.trim();
  const listed = reviews.filter((review) => review.urls.includes(url));
  const mayShow = (/** @type {VideoReview} */ review) =>
    isReviewInForce(review, approvals, now) &&
    (review.cecHoursShown === null || (slugKey(course) !== '' && slugKey(review.slug) === slugKey(course)));
  return listed.length > 0 && listed.every(mayShow) ? url : null;
}
