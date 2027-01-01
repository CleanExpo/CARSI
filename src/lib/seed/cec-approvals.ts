/**
 * IICRC CEC approvals registry — the single source of truth for CEC hours.
 *
 * Licence-critical (CLAUDE.md § "IICRC / CEC — root cause + enforcement"): CARSI may
 * display CEC hours for a course ONLY after the IICRC has approved that course
 * (per-course submission via CECCourse@iicrcnet.org — see
 * `scripts/generate-cec-submission.ts`). The founder records each approval in
 * `data/seed/cec-approvals.json`; nothing else is approval. The registry is validated
 * fail-closed in CI by `npm run check:cec` (`scripts/check-cec-approvals.mjs`), and the
 * compliance scanner (`scripts/check-iicrc-compliance.mjs`) derives its approved-slug
 * allow-list from the same file, so there is exactly one place approval lives.
 */

import { COURSE_REWRITES, isUnapprovedRewrite } from './course-rewrites';
import { formatCecHoursForDisplay } from '@/lib/cec-display';

import registryJson from '../../../data/seed/cec-approvals.json';

export const CEC_APPROVAL_STATUSES = ['approved', 'submitted', 'not_submitted'] as const;

export type CecApprovalStatus = (typeof CEC_APPROVAL_STATUSES)[number];

export interface CecApprovalEntry {
  /** Catalog course slug (must exist in data/seed/courses-catalog.json). */
  slug: string;
  status: CecApprovalStatus;
  /** CEC hours the IICRC has approved for this course (whole number ≥ 1). Only meaningful when status is 'approved'. */
  approvedHours?: number | null;
  /** ISO date the IICRC confirmed approval. */
  approvedAt?: string | null;
  /** IICRC reference / correspondence identifier for the approval. */
  iicrcReference?: string | null;
  /** Where the evidence lives (email, letter, directory listing). */
  evidence?: string | null;
  /** ISO date the IICRC approval lapses (three years after approval per the founder's list). */
  expiresAt?: string | null;
  /**
   * Earlier approvals of the same class, oldest first. When a renewal is recorded, the old window
   * moves here before `approvedAt` and `expiresAt` change, so a learner who finished under the old
   * approval keeps that credit and nobody who finished in a gap gains any.
   */
  priorPeriods?: CecApprovalPeriod[] | null;
}

/** One closed approval window: credit runs from `approvedAt` up to, not including, `expiresAt`. */
export interface CecApprovalPeriod {
  approvedHours: number;
  approvedAt: string;
  expiresAt: string;
  iicrcReference: string;
}

interface CecApprovalsFile {
  version: number;
  approvals: CecApprovalEntry[];
}

/** Pure lookup over an explicit registry — used directly by tests. */
export function approvedCecHoursFromRegistry(
  approvals: readonly CecApprovalEntry[],
  slug: string | null | undefined
): number | null {
  if (!slug?.trim()) return null;
  const key = slug.trim().toLowerCase();
  for (const entry of approvals) {
    if (entry.slug.trim().toLowerCase() !== key) continue;
    if (entry.status !== 'approved') return null;
    const hours = entry.approvedHours;
    return typeof hours === 'number' && Number.isFinite(hours) && hours > 0 ? hours : null;
  }
  return null;
}

const registry = registryJson as CecApprovalsFile;

/** All registry entries (any status). */
export function getCecApprovalEntries(): readonly CecApprovalEntry[] {
  return registry.approvals ?? [];
}

/** The registry entry for a slug, if any. */
export function getCecApproval(slug: string | null | undefined): CecApprovalEntry | null {
  if (!slug?.trim()) return null;
  const key = slug.trim().toLowerCase();
  return getCecApprovalEntries().find((e) => e.slug.trim().toLowerCase() === key) ?? null;
}

/**
 * CEC hours the IICRC has approved for a course, or null when the course has no recorded
 * approval. This is the ONLY legitimate read path for a CEC-hours display value.
 */
export function getApprovedCecHours(slug: string | null | undefined): number | null {
  return approvedCecHoursFromRegistry(getCecApprovalEntries(), slug);
}

/** Slugs with a confirmed IICRC approval (for guards and audits). */
export function getApprovedCecSlugs(): string[] {
  return getCecApprovalEntries()
    .filter((e) => e.status === 'approved')
    .map((e) => e.slug);
}

/**
 * True when the registry holds this exact slug with status 'approved' (GP-748). Only such a
 * course may name the IICRC in its copy, page or structured data; every other course says only
 * that it is a CARSI course and credential. scripts/check-iicrc-scope.mjs uses the same rule.
 */
export function isCecApprovedCourse(slug: string | null | undefined): boolean {
  return getCecApproval(slug)?.status === 'approved';
}

/** An approval window ready to compare with a moment: credit runs from `from` up to, not including, `to`. */
export type CecCreditWindow = CecApprovalPeriod & { from: number; to: number };

/**
 * Every readable approval window on an entry, oldest first: the earlier ones in `priorPeriods` and,
 * while the entry is approved, the current one. FAIL-CLOSED: a window with no hours, or with a
 * missing or unparseable start or end, is dropped, because "we do not know when it applies" must
 * not support a CEC claim.
 *
 * This is the only reader of approval dates. What a learner earned is decided from it by
 * `resolveCourseCredit` (src/lib/server/course-cec-hours.ts) and nowhere else.
 */
export function cecCreditWindows(entry: CecApprovalEntry | null | undefined): CecCreditWindow[] {
  if (!entry) return [];
  const periods: Partial<CecApprovalPeriod>[] = [...(entry.priorPeriods ?? [])];
  if (entry.status === 'approved') periods.push(entry as Partial<CecApprovalPeriod>);
  return periods
    .map((p) => ({
      approvedHours: typeof p.approvedHours === 'number' ? p.approvedHours : Number.NaN,
      approvedAt: p.approvedAt ?? '',
      expiresAt: p.expiresAt ?? '',
      iicrcReference: p.iicrcReference ?? '',
      from: p.approvedAt ? Date.parse(p.approvedAt) : Number.NaN,
      to: p.expiresAt ? Date.parse(p.expiresAt) : Number.NaN,
    }))
    .filter((w) => w.approvedHours > 0 && [w.approvedHours, w.from, w.to].every(Number.isFinite))
    .sort((a, b) => a.from - b.from);
}

/** The approval window that covers `at`, or null when none does (before, after, or in a gap). */
export function cecWindowCovering(
  entry: CecApprovalEntry | null | undefined,
  at: Date
): CecCreditWindow | null {
  const t = at.getTime();
  return cecCreditWindows(entry).find((w) => t >= w.from && t < w.to) ?? null;
}

/**
 * True while the register gives this entry credit now or later: an approval in force, an approval
 * recorded ahead of its start, or an earlier period still running while a renewal is pending.
 * FAIL-CLOSED: a period whose hours or dates cannot be read counts as still giving credit.
 */
export function registerStillGivesCredit(
  entry: CecApprovalEntry | null | undefined,
  now: Date = new Date()
): boolean {
  if (!entry) return false;
  const recorded = (entry.priorPeriods?.length ?? 0) + (entry.status === 'approved' ? 1 : 0);
  const readable = cecCreditWindows(entry);
  return readable.length < recorded || readable.some((w) => w.to > now.getTime());
}

/**
 * True when an approval window covers `now`. A renewal recorded before its start date is not in
 * force yet, and an approval lapses at 00:00 UTC on its `expiresAt` date.
 */
export function isCecApprovalCurrent(entry: CecApprovalEntry, now: Date = new Date()): boolean {
  return cecWindowCovering(entry, now) !== null;
}

/**
 * The approval in force for a slug, or null (none, lapsed, not started, or in a gap). Its hours,
 * dates and reference are those of the window that covers `now`, which is an earlier period when a
 * renewal has been recorded ahead of its start or is still pending with the IICRC.
 */
export function getCurrentCecApproval(
  slug: string | null | undefined,
  now: Date = new Date(),
  entries: readonly CecApprovalEntry[] = getCecApprovalEntries(),
  rewrites = COURSE_REWRITES
): CecApprovalEntry | null {
  if (!slug?.trim()) return null;
  const key = slug.trim().toLowerCase();
  const entry = entries.find((e) => e.slug.trim().toLowerCase() === key);
  const window = cecWindowCovering(entry, now);
  if (!entry || !window) return null;
  // Rewritten after its approval: the listing, the count and the page all drop its hours together.
  if (isUnapprovedRewrite(key, now, rewrites)) return null;
  const { approvedHours, approvedAt, expiresAt, iicrcReference } = window;
  return { ...entry, status: 'approved', approvedHours, approvedAt, expiresAt, iicrcReference };
}

/**
 * The approval that lets the page at `url` state a credit figure today, or null. Only a course's own
 * page counts, matched on the whole slug: a slug that is part of a longer one is another course.
 */
export function currentCecApprovalForUrl(
  url: string,
  now: Date = new Date()
): CecApprovalEntry | null {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  const slug = /^\/courses\/([^/]+)\/?$/.exec(path)?.[1];
  return slug ? getCurrentCecApproval(slug, now) : null;
}

/**
 * Public selling surfaces (course page, CEC hub): only advertise CEC hours for an approval
 * that is in force today. Returns the course with the hours of the approval in force, and with
 * `cec_hours` cleared when there is none, so every downstream CEC line disappears together.
 */
export function withCurrentCecHoursOnly<T extends { slug: string; cec_hours?: string | null }>(
  course: T,
  now: Date = new Date(),
  entries: readonly CecApprovalEntry[] = getCecApprovalEntries()
): T {
  if (!course.cec_hours) return course;
  const hours = getCurrentCecApproval(course.slug, now, entries)?.approvedHours ?? null;
  return Number(course.cec_hours) === hours
    ? course
    : { ...course, cec_hours: formatCecHoursForDisplay(hours) };
}

/** A published course with an in-force CEC approval, for the `/iicrc-cec-courses` hub. */
export type CurrentCecCourse<T> = { course: T; approvedHours: number; expiresAt: string };

/**
 * Published courses with an in-force CEC approval, in the order given. Only courses in
 * `published` are listed, so a registry entry for an unpublished course never appears.
 */
export function selectCurrentCecCourses<T extends { slug: string }>(
  published: readonly T[],
  now: Date = new Date(),
  entries: readonly CecApprovalEntry[] = getCecApprovalEntries()
): CurrentCecCourse<T>[] {
  const out: CurrentCecCourse<T>[] = [];
  const seen = new Set<string>();
  for (const course of published) {
    const key = course.slug.trim().toLowerCase();
    if (seen.has(key)) continue;
    const entry = getCurrentCecApproval(course.slug, now, entries);
    if (!entry) continue;
    seen.add(key);
    out.push({
      course,
      approvedHours: entry.approvedHours as number,
      expiresAt: entry.expiresAt as string,
    });
  }
  return out;
}
