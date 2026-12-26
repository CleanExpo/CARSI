import { formatCecHoursForDisplay } from '@/lib/cec-display';
import { isCecExcludedSlug } from '@/lib/seed/cec-professional-assignments';
import {
  certificateCecHoursAt,
  getApprovedCecHours,
  getCurrentCecApproval,
} from '@/lib/seed/cec-approvals';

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
  cecHours?: unknown; iicrcDiscipline?: unknown;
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

/** The moment a completion counts from: the first one, which later course edits never move (GP-659). */
export function creditDate(enrollment: {
  firstCompletedAt?: Date | null;
  completedAt?: Date | null;
}): Date | null {
  return enrollment.firstCompletedAt ?? enrollment.completedAt ?? null;
}

/**
 * CEC hours one learner's completion earned. Use this, not `resolveLmsCourseCecHours`, wherever a
 * figure is about a finished course: certificate, verify page, transcript, IICRC submission.
 * `resolveLmsCourseCecHours` knows nothing about dates, so it keeps answering after an approval
 * lapses.
 */
export function resolveEarnedCecHours(
  slug: string | null | undefined,
  completedAt: Date | null | undefined
): number | null {
  if (!slug || isCecExcludedSlug(slug)) return null;
  return certificateCecHoursAt(slug, completedAt);
}

/**
 * CEC hours to show beside one enrolment: what it earned once finished, or what finishing it now
 * would earn while the approval is in force.
 */
export function resolveEnrollmentCecHours(
  slug: string,
  enrollment: { firstCompletedAt?: Date | null; completedAt?: Date | null },
  now: Date = new Date()
): number | null {
  const finishedAt = creditDate(enrollment);
  if (finishedAt) return resolveEarnedCecHours(slug, finishedAt);
  return getCurrentCecApproval(slug, now) ? resolveLmsCourseCecHours({ slug }) : null;
}

/** Formatted CEC label for listings and certificates (`"4"`, `"2.5"`, or null). */
export function formatLmsCourseCecHoursLabel(course: LmsCourseCecSource): string | null {
  return formatCecHoursForDisplay(resolveLmsCourseCecHours(course));
}

/**
 * CEC label for public selling listings (catalogue, homepage cards, search): as
 * `formatLmsCourseCecHoursLabel`, but only while the approval is in force at `now` (GP-653).
 * A lapsed approval must not keep advertising CEC hours or a place under the IICRC CEC tab.
 * Certificates and credentials use `resolveEarnedCecHours`: hours earned while the approval was
 * in force stay earned, and a course finished after it lapsed earns none.
 */
export function formatCurrentCecHoursLabel(
  course: LmsCourseCecSource,
  now: Date = new Date()
): string | null {
  return getCurrentCecApproval(course.slug, now) ? formatLmsCourseCecHoursLabel(course) : null;
}
