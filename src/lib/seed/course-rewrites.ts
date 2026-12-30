/**
 * The permanent record of courses whose text was rewritten after the class was approved. It decides
 * when a completion is of text nobody approved. It imports nothing, so the approvals register reader
 * (./cec-approvals) can apply it to every listing, count and page. See ./credit-hold for the rules.
 */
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
