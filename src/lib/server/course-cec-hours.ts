import { formatCecHoursForDisplay } from '@/lib/cec-display';
import { type CertificateDay, certificateDay } from '@/lib/certificate/certificate-day';
import { isCecExcludedSlug } from '@/lib/seed/cec-professional-assignments';
import {
  type CecApprovalEntry,
  type CecCreditWindow,
  cecCreditWindows,
  cecWindowCovering,
  getApprovedCecHours,
  getCecApproval,
  getCecApprovalEntries,
  hasCreditToCome,
  isCecApprovedCourse,
} from '@/lib/seed/cec-approvals';

// The founder's list as it was recorded on 27/08/2026, kept unchanged. See `isOriginalApproval`.
import originalList from '../../../config/fixtures/cec-approvals-2026-08-27.json';

/** Course fields used to resolve IICRC CEC hours for certificates and credentials. */
export type LmsCourseCecSource = {
  slug: string;
  cecHours?: number | null;
  shortDescription?: string | null;
  description?: string | null;
  meta?: unknown;
  durationHours?: number | null;
  iicrcDiscipline?: string | null;
};

/** Deny-only admission for new uncredentialled curriculum; zero is not CEC approval. */
export function hasUncredentialledStoredCecIdentity(course: {
  cecHours?: unknown;
  iicrcDiscipline?: unknown;
}): boolean {
  return course.cecHours === 0 && course.iicrcDiscipline === null;
}

/**
 * CEC hours for a course on public listings, certificates and credentials.
 *
 * REGISTRY-ONLY, FAIL-CLOSED (licence-critical, GP-498). CEC hours display ONLY from a
 * founder-confirmed entry in the CEC approvals registry (data/seed/cec-approvals.json, the
 * SSOT). The DB/LMS `cecHours` column is WordPress-import pollution — stale values the IICRC
 * never approved — and is DELIBERATELY NOT consulted here; trusting it rendered "N IICRC CECs"
 * on unapproved courses on prod (fundamental-business-framework/glass-cleaning/PPE). Duration,
 * prose, meta and professional assignment are likewise never approval. An unapproved course
 * shows no CEC, never a fabricated one. (The founder-set catalog mechanism lives in the
 * git-controlled `courses-catalog.json` via `resolveCatalogCecHours`; this DB read path must
 * not inherit that trust because its `cecHours` provenance is the polluted DB column.)
 */
export function resolveLmsCourseCecHours(course: LmsCourseCecSource): number | null {
  if (isCecExcludedSlug(course.slug)) return null;

  const approved = getApprovedCecHours(course.slug);
  return approved != null && approved > 0 ? approved : null;
}

/**
 * An enrolment's completion dates. Both are required, and null only when the database holds null:
 * a query that forgets to select `firstCompletedAt` must not compile, because credit would then
 * silently follow the later date.
 */
export type CompletionDates = {
  /** Set once and never moved by a revocation, re-purchase or course edit (GP-659). */
  firstCompletedAt: Date | null;
  completedAt: Date | null;
};

/**
 * Why a course carries the hours it does:
 * - `approved-window`: finished while an approval was in force.
 * - `before-register`: finished before the first approval on the founder's original list.
 *   Certificates only.
 * - `offer`: not finished; finishing it now would earn the hours of the approval in force.
 * - `none`: no credit.
 */
export type CourseCreditRule = 'approved-window' | 'before-register' | 'offer' | 'none';

export type CourseCredit = {
  /** The instant that decides the credit: the first completion. For comparing, never printing. */
  completedOn: Date | null;
  /** The date to print beside the hours: the day of `completedOn`. */
  completedDay: CertificateDay | null;
  /** The day of a later completion of the same enrolment, or null. It never changes the credit. */
  completedAgainDay: CertificateDay | null;
  /** Hours this learner has earned. Null when unfinished or when no approval applied. */
  earnedHours: number | null;
  /** Hours finishing now would earn. Null once finished, or when no approval is in force. */
  offeredHours: number | null;
  rule: CourseCreditRule;
};

/**
 * True when this is the approval the founder's original list records for this course: same start,
 * hours and reference (its end may since have come forward). A date alone is not enough. An approval
 * recorded later with an early start date would otherwise give credit on certificates issued before
 * anybody had applied for it.
 */
function isOriginalApproval(slug: string, window: CecCreditWindow): boolean {
  return originalList.approvals.some(
    (o) =>
      o.slug === slug &&
      o.approvedAt === window.approvedAt &&
      o.approvedHours === window.approvedHours &&
      o.iicrcReference === window.iicrcReference
  );
}

/**
 * THE ONE PLACE a learner's CEC credit is decided: which date counts, how many hours, and why.
 * Certificates, the verify page, transcripts, dashboards, renewal totals, reminders, IICRC
 * submissions and "what would I earn today" all call this, so they cannot disagree.
 * `cec-credit-callers.test.ts` fails if any other file works out a date or hours for itself.
 *
 * `use` is required, so each caller says what its figure is for:
 * - `certificate`: evidence the learner already holds. A completion before the first recorded
 *   window keeps that window's hours, for courses on the founder's original list only. That list
 *   starts in 2024 and does not say whether an earlier approval existed, so those issued
 *   certificates are not changed here. A course approved since then had no approval before it, so
 *   finishing it earlier earned nothing.
 * - `claim`: anything counted toward an IICRC renewal or sent to the IICRC. Only an approval on
 *   the register that covers the completion counts.
 *
 * `enrollment: null` asks only what finishing the course at `now` would earn.
 */
export function resolveCourseCredit({
  slug,
  enrollment,
  use,
  now = new Date(),
  entries = getCecApprovalEntries(),
}: {
  slug: string | null | undefined;
  enrollment: CompletionDates | null;
  use: 'certificate' | 'claim';
  now?: Date;
  entries?: readonly CecApprovalEntry[];
}): CourseCredit {
  const completedOn = enrollment?.firstCompletedAt ?? enrollment?.completedAt ?? null;
  const latest = enrollment?.completedAt ?? null;
  const credit: CourseCredit = {
    completedOn,
    completedDay: completedOn && !Number.isNaN(+completedOn) ? certificateDay(completedOn) : null,
    completedAgainDay:
      completedOn && latest && latest > completedOn ? certificateDay(latest) : null,
    earnedHours: null,
    offeredHours: null,
    rule: 'none',
  };

  const key = slug?.trim().toLowerCase();
  if (!key || isCecExcludedSlug(key)) return credit;
  const entry = entries.find((e) => e.slug.trim().toLowerCase() === key);

  if (!completedOn) {
    const offered = cecWindowCovering(entry, now);
    return offered ? { ...credit, offeredHours: offered.approvedHours, rule: 'offer' } : credit;
  }

  const earned = cecWindowCovering(entry, completedOn);
  if (earned) return { ...credit, earnedHours: earned.approvedHours, rule: 'approved-window' };

  const first = cecCreditWindows(entry)[0];
  if (
    use === 'certificate' &&
    first &&
    isOriginalApproval(key, first) &&
    completedOn.getTime() < first.from
  ) {
    return { ...credit, earnedHours: first.approvedHours, rule: 'before-register' };
  }
  return credit;
}

/**
 * The day a certificate says it was issued. The first download stores the completion it was issued
 * for (`markCertificateIssued`) and later ones leave it alone, so this gives the same day before and
 * after. Rows stamped by older code keep the time of their last download.
 */
export function certificateIssuedDay(enrollment: {
  certificateIssuedAt?: Date | null;
  completedAt: Date | null;
}): CertificateDay | null {
  const at = enrollment.certificateIssuedAt ?? enrollment.completedAt;
  return at && certificateDay(at);
}

/** CEC hours that finishing `slug` at `now` would earn, for a learner who has not finished it. */
export function offeredCecHours(
  slug: string | null | undefined,
  now: Date = new Date()
): number | null {
  return resolveCourseCredit({ slug, enrollment: null, use: 'claim', now }).offeredHours;
}

/**
 * True when a course page may name the IICRC (GP-748): the course is approved on the register, or an
 * approval of it still runs. A course on hold gives credit until its date, so its page must say so.
 */
export function mayNameTheIicrc(slug: string | null | undefined, now: Date = new Date()): boolean {
  return isCecApprovedCourse(slug) || offeredCecHours(slug, now) !== null;
}

/**
 * True when a completion could carry CEC credit, so the course needs a passed assessment (GP-432):
 * it is approved on the register, or an earlier approval still runs, or is yet to start, while its
 * renewal is pending. A course published just before its credit starts must already have its quiz.
 * The completion rule and the publish check both ask this, so they cannot disagree (GP-827).
 */
export function needsAssessmentForCec(slug: string): boolean {
  if (isCecExcludedSlug(slug)) return false;
  return resolveLmsCourseCecHours({ slug }) !== null || hasCreditToCome(getCecApproval(slug), new Date());
}

/** Formatted CEC label for listings and certificates (`"4"`, `"2.5"`, or null). */
export function formatLmsCourseCecHoursLabel(course: LmsCourseCecSource): string | null {
  return formatCecHoursForDisplay(resolveLmsCourseCecHours(course));
}

/**
 * CEC label for public selling listings (catalogue, homepage cards, search): as
 * `formatLmsCourseCecHoursLabel`, but only while the approval is in force at `now` (GP-653).
 * A lapsed approval must not keep advertising CEC hours or a place under the IICRC CEC tab.
 * A figure about one learner's completion comes from `resolveCourseCredit` instead.
 */
export function formatCurrentCecHoursLabel(
  course: LmsCourseCecSource,
  now: Date = new Date()
): string | null {
  return formatCecHoursForDisplay(offeredCecHours(course.slug, now));
}
