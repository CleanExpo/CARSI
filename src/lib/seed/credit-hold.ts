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

export interface CourseRewrite {
  /** From here a completion is of the new text. */
  rewrittenAt: string;
  /** From here the new text earns credit. Null while the course is held. */
  creditResumesAt: string | null;
}

/** 30/12/2026, Brisbane time. On that day all seven were unpublished drafts. */
const HELD: CourseRewrite = { rewrittenAt: '2026-12-30T00:00:00+10:00', creditResumesAt: null };

export const COURSE_REWRITES: Readonly<Record<string, CourseRewrite>> = {
  'introduction-to-biological-contaminants-and-treatments': HELD,
  'introduction-to-developing-a-drying-protocol': HELD,
  'introduction-to-drying-difficult-materials': HELD,
  'introduction-to-exterior-envelope-drying-strategies': HELD,
  'introduction-to-hvac-systems-and-drying-strategies': HELD,
  'introduction-to-large-loss-drying-projects': HELD,
  'introduction-to-upholstery-cleaning-and-drying': HELD,
};

export const CREDIT_HOLD_SLUGS: readonly string[] = Object.keys(COURSE_REWRITES);

type Rewrites = Readonly<Record<string, CourseRewrite>>;

const rewriteOf = (slug: string, rewrites: Rewrites): CourseRewrite | undefined => {
  const key = slug.trim().toLowerCase();
  return Object.hasOwn(rewrites, key) ? rewrites[key] : undefined;
};

/** True until the founder has settled the credit and that day has come. */
export function isCreditHeld(
  slug: string,
  now: Date = new Date(),
  rewrites: Rewrites = COURSE_REWRITES
): boolean {
  const rewrite = rewriteOf(slug, rewrites);
  if (!rewrite) return false;
  return !(rewrite.creditResumesAt && now.getTime() >= Date.parse(rewrite.creditResumesAt));
}

/**
 * True when finishing `slug` at `at` means finishing rewritten text that had no approval that day.
 * A date that cannot be read counts as one of those days.
 */
export function isUnapprovedRewrite(
  slug: string,
  at: Date,
  rewrites: Rewrites = COURSE_REWRITES
): boolean {
  const rewrite = rewriteOf(slug, rewrites);
  if (!rewrite || at.getTime() < Date.parse(rewrite.rewrittenAt)) return false;
  return !(rewrite.creditResumesAt && at.getTime() >= Date.parse(rewrite.creditResumesAt));
}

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

/** The importers' rule: a held course may be loaded as a draft, never as published. */
export function creditHoldImportRefusal(
  course: { slug: string; status?: string | null },
  now: Date = new Date()
): string | null {
  if ((course.status ?? '').trim().toLowerCase() === 'draft') {
    return null;
  }
  const reason = creditHoldReason(course.slug, now);
  return reason ? `${course.slug}: ${reason}` : null;
}
