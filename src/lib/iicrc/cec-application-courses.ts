/**
 * Courses CARSI is putting to the IICRC for CEC approval (founder scope, 19/12/2026: 34 courses).
 *
 * The IICRC's application checklist wants its disclaimer shown before registration and at the start
 * of the course, so these pages carry it while they are still NOT approved. Being listed here is
 * not approval and grants nothing else: no CEC hours, badge or provider wording. Approval lives
 * only in data/seed/cec-approvals.json.
 *
 * Remove a slug if its application is dropped. Once a course is recorded as approved, remove it
 * here in the same change; IicrcDisclaimer.test.tsx fails while a slug is in both places.
 */
export const CEC_APPLICATION_SLUGS: readonly string[] = [
  // Wave 1: published courses
  'psychrometry-building-science-for-drying',
  'moisture-meters-readings-and-dry-standards',
  'level-2-mould-remediation-30ee3492',
  'asthma-and-allergy-course',
  'water-damage-restoration-fundamentals',
  'water-damage-essentials',
  'air-quality-and-odour-identification-and-deodorisation-essentials',
  'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies',
  'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
  'moisture-mould-and-indoor-air-quality-understanding-the-link',
  'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
  'documenting-and-reporting-air-quality-improvements',
  'introduction-to-drying-educational-and-institutional-sites',
  'introduction-to-drying-health-care-facilities',
  'introduction-to-drying-hospitality-and-lodging-sites',
  'introduction-to-drying-industrial-and-manufacturing-sites',
  'introduction-to-drying-transportation-and-vehicles',
  'introduction-to-infrared-thermography-for-drying',
  'introduction-to-ultraviolet-light-and-fluorescence',
  'introduction-to-recovery-of-submerged-items-and-contents',
  'introduction-to-restoration-of-antiques-and-fine-furnishings',
  'introduction-to-water-damage-litigation-support',
  'avian-influenza-awareness-restoration-iaq-facilities',
  // Wave 2: drafts being finished
  'level-3-mould-remediation-c5797369',
  'whs-fundamentals-for-restoration-and-cleaning-professionals',
  'mould-remediation-fundamentals',
  'structural-drying-fundamentals',
  'category-3-sewage-black-water-remediation',
  'fire-smoke-damage-restoration-fundamentals',
  'trauma-crime-scene-decontamination-fundamentals',
  'carpet-cleaning-fundamentals',
  'timber-floor-assessment-restoration',
  'assessing-indoor-environment-conditions',
  'asbestos-awareness-for-restoration-technicians',
];

const applicationSlugs = new Set(CEC_APPLICATION_SLUGS);

/** True when CARSI is applying for IICRC CEC approval of this course. Not an approval. */
export function isCecApplicationCourse(slug: string | null | undefined): boolean {
  return applicationSlugs.has(slug?.trim().toLowerCase() ?? '');
}
