/**
 * Courses held as drafts because their text was rewritten after the class was approved.
 *
 * The register (data/seed/cec-approvals.json) still gives the old class credit, so publishing one
 * would show credit for text nobody approved. The hold is a fixed list, not a catalogue field, so
 * editing or losing `meta.creditHoldNote` cannot release a course.
 *
 * Never delete an entry. When the founder has settled the credit for the new text, a reviewed change
 * sets `creditResumesAt`. That lets the course be published, and still gives no credit to anyone who
 * finished the new text before that day.
 *
 * Read by the admin publish gate, both catalogue importers, the staff enrolment grant and
 * `resolveCourseCredit`, which gives no credit for finishing the rewritten text.
 */
import { getCecApproval, registerStillGivesCredit, type CecApprovalEntry } from './cec-approvals';
import { isCreditHeld } from './course-rewrites';

export * from './course-rewrites';

/** Why a held course may not be published, or null when it is not held or no credit is left. */
export function creditHoldReason(
  slug: string,
  now: Date = new Date(),
  entry: CecApprovalEntry | null = getCecApproval(slug)
): string | null {
  if (!isCreditHeld(slug, now)) return null;
  if (!registerStillGivesCredit(entry, now)) return null;
  return 'This course was rewritten after its class was approved, and the approvals register still gives it credit from the old text. It stays a draft until the founder settles the credit.';
}

type ImportRow = { slug: string; status?: string | null; isPublished?: boolean | null };

/** Published by either field: `status` is canonical, and the old column still opens it for admins. */
function isPublishedRow(c: ImportRow): boolean {
  return (c.status ?? '').trim().toLowerCase() !== 'draft' || c.isPublished === true;
}

/**
 * The importers' rule: a held course may be loaded as a draft, never as published. Both fields are
 * read, because the admin pages treat a course as published when either one says so.
 */
export function creditHoldImportRefusal(course: ImportRow, now: Date = new Date()): string | null {
  if (!isPublishedRow(course)) return null;
  const reason = creditHoldReason(course.slug, now);
  return reason ? `${course.slug}: ${reason}` : null;
}
