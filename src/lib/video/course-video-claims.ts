/**
 * Which course videos may be shown to the public (licence-critical).
 *
 * The words inside a video are pixels and sound, so no text scan of the repo or the database can
 * see them. Trailers rendered in July 2026 predate the approved wording
 * (src/lib/iicrc/approved-wording.ts), and nothing noticed.
 *
 * `data/video/course-video-claims.json` records what a review of each video found. The public
 * course page and course API show a video only when its exact address is listed there as `clear`.
 * Everything else is left out whatever the database holds, and the page shows the course picture.
 * Clearing or withdrawing a video needs a release, not a database change.
 */
import ledger from '../../../data/video/course-video-claims.json';
import { getCecApprovalEntries } from '@/lib/seed/cec-approvals';
import { clearedVideoUrl } from './cleared-course-video.mjs';

export function clearedCourseVideoUrl(
  stored: unknown,
  courseSlug: string,
  now: Date = new Date()
): string | null {
  return clearedVideoUrl(stored, courseSlug, ledger.videos, getCecApprovalEntries(), now);
}
