/**
 * What a test expects the approvals register to say, read straight from data/seed/cec-approvals.json.
 *
 * A test that takes its list from the code it is testing passes when that code loses a course. One
 * that expects a fixed number fails when an approval, a hold or a renewal is recorded. Compare by
 * course name with this file instead. It shares nothing with the site's readers on purpose: do not
 * import them here.
 */
import { readFileSync } from 'node:fs';

// From the repository root, where every suite runs. A module URL is not a file under jsdom.
const read = (path) => JSON.parse(readFileSync(path, 'utf8')).approvals;
const register = read('data/seed/cec-approvals.json');
const slugs = (entries) => entries.map((entry) => entry.slug).sort();

/** The 38 courses on the founder's list of 27/08/2026. */
export const ORIGINAL_APPROVED = slugs(read('config/fixtures/cec-approvals-2026-08-27.json'));

/** Slugs whose entry says "approved", sorted. */
export const RECORDED_APPROVED = slugs(register.filter((entry) => entry.status === 'approved'));

/** The hours recorded for each approved slug. */
export const RECORDED_HOURS = Object.fromEntries(
  register.filter((e) => e.status === 'approved').map((e) => [e.slug, e.approvedHours])
);

/** Slugs approved now or in an earlier period, sorted: a course on hold is still one of these. */
export const EVER_APPROVED = slugs(
  register.filter((entry) => entry.status === 'approved' || entry.priorPeriods?.length > 0)
);

/** Slugs approved now, or whose earlier approval still runs today (a course on hold), sorted. */
export const APPROVED_OR_RUNNING = slugs(
  register.filter(
    (entry) =>
      entry.status === 'approved' ||
      (entry.priorPeriods ?? []).some(
        (p) => Date.parse(p.approvedAt) <= Date.now() && Date.now() < Date.parse(p.expiresAt)
      )
  )
);

/** Every approval recorded for a course, earlier and current, with its dates. */
export const registerPeriods = (slug) => {
  const entry = register.find((e) => e.slug === slug);
  return [...(entry?.priorPeriods ?? []), ...(entry?.status === 'approved' ? [entry] : [])];
};

/** The 34 courses the founder put forward for approval on 19/12/2026. */
export const APPLICANTS = [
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
].sort();

// No test may pass on a register that has lost one of the original approvals, or lists none.
const lost = ORIGINAL_APPROVED.filter((slug) => !EVER_APPROVED.includes(slug));
if (lost.length > 0) throw new Error(`the register lost the approval of ${lost.join(', ')}`);
if (RECORDED_APPROVED.length === 0) throw new Error('the register lists no approved course');
