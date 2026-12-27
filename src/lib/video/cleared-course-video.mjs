/**
 * The one rule for whether a course video may be shown. The site
 * (src/lib/video/course-video-claims.ts) and the daily check
 * (scripts/check-live-video-claims.mjs) both use it.
 *
 * It is an allow-list of exact addresses. Nothing here reads or interprets a link, so a new,
 * misspelt, shortened or decorated address is simply not on the list and is not shown.
 *
 * @typedef {{ slug: string, urls: string[], verdict: string, saysAccredited: string | null, cecHoursShown: number | null }} VideoReview
 * @typedef {{ slug: string, status: string, approvedHours?: number | null, expiresAt?: string | null }} Approval
 */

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
  const approval = approvals.find((a) => a.slug === review.slug && a.status === 'approved');
  return (
    approval !== undefined &&
    approval.approvedHours === review.cecHoursShown &&
    now.getTime() < Date.parse(approval.expiresAt ?? '')
  );
}

/**
 * The address to show, or null. Every review that lists it must be in force.
 *
 * @param {unknown} stored
 * @param {readonly VideoReview[]} reviews
 * @param {readonly Approval[]} approvals
 * @param {Date} [now]
 * @returns {string | null}
 */
export function clearedVideoUrl(stored, reviews, approvals, now = new Date()) {
  if (typeof stored !== 'string') return null;
  const url = stored.trim();
  const listed = reviews.filter((review) => review.urls.includes(url));
  return listed.length > 0 && listed.every((review) => isReviewInForce(review, approvals, now)) ? url : null;
}
