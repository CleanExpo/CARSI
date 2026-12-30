/**
 * Courses held as drafts because their text was rewritten after the class was approved.
 *
 * The register (data/seed/cec-approvals.json) still gives the old class credit, so publishing one
 * would show credit for text nobody approved. The hold is a fixed list, not a catalogue field, so
 * editing or losing `meta.creditHoldNote` cannot release a course. A slug leaves this list only in a
 * reviewed change, after the founder has settled the credit for the new text.
 *
 * Read by the admin publish gate and by both catalogue importers.
 */
import { getCecApproval, registerStillGivesCredit, type CecApprovalEntry } from './cec-approvals';

export const CREDIT_HOLD_SLUGS: readonly string[] = [
  'introduction-to-biological-contaminants-and-treatments',
  'introduction-to-developing-a-drying-protocol',
  'introduction-to-drying-difficult-materials',
  'introduction-to-exterior-envelope-drying-strategies',
  'introduction-to-hvac-systems-and-drying-strategies',
  'introduction-to-large-loss-drying-projects',
  'introduction-to-upholstery-cleaning-and-drying',
];

/** Why a held course may not be published, or null when it is not held or no credit is left. */
export function creditHoldReason(
  slug: string,
  now: Date = new Date(),
  entry: CecApprovalEntry | null = getCecApproval(slug)
): string | null {
  if (!CREDIT_HOLD_SLUGS.includes(slug.trim().toLowerCase())) return null;
  if (!registerStillGivesCredit(entry, now)) return null;
  return 'This course was rewritten after its class was approved, and the approvals register still gives it credit from the old text. It stays a draft until the founder settles the credit.';
}

/** The importers' rule: a held course may be loaded as a draft, never as published. */
export function creditHoldImportRefusal(
  course: { slug: string; status?: string | null; isPublished?: boolean | null },
  now: Date = new Date()
): string | null {
  if ((course.status ?? '').trim().toLowerCase() === 'draft' && course.isPublished !== true) {
    return null;
  }
  const reason = creditHoldReason(course.slug, now);
  return reason ? `${course.slug}: ${reason}` : null;
}
