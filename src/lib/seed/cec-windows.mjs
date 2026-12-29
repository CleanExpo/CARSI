/**
 * The only reader of approval dates (data/seed/cec-approvals.json). The site reads them through
 * src/lib/seed/cec-approvals.ts; plain scripts import this file. A reader of `status` alone is wrong
 * twice: a course on hold keeps its credit until the hold's date, and an approved one may have
 * lapsed or not started yet.
 *
 * @typedef {{ approvedHours: number, approvedAt: string, expiresAt: string, iicrcReference: string, from: number, to: number }} CecCreditWindow
 *   An approval window ready to compare with a moment: credit runs from `from` up to, not including, `to`.
 * @typedef {{ approvedHours?: number | null, approvedAt?: string | null, expiresAt?: string | null, iicrcReference?: string | null }} Period
 * @typedef {Period & { status: string, priorPeriods?: readonly Period[] | null }} Entry
 */

/**
 * Every readable approval window on an entry, oldest first: the earlier ones in `priorPeriods` and,
 * while the entry is approved, the current one. FAIL-CLOSED: a window with no hours, or with a
 * missing or unparseable start or end, is dropped, because "we do not know when it applies" must
 * not support a CEC claim.
 *
 * @param {Entry | null | undefined} entry
 * @returns {CecCreditWindow[]}
 */
export function cecCreditWindows(entry) {
  if (!entry) return [];
  const periods = [...(entry.priorPeriods ?? []), ...(entry.status === 'approved' ? [entry] : [])];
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

/**
 * The approval window that covers `at`, or null when none does (before, after, or in a gap).
 *
 * @param {Entry | null | undefined} entry
 * @param {Date} at
 */
export function cecWindowCovering(entry, at) {
  const t = at.getTime();
  return cecCreditWindows(entry).find((w) => t >= w.from && t < w.to) ?? null;
}

/**
 * The hours a course may claim at `at`, or null: the question every checker asks.
 *
 * @param {readonly (Entry & { slug: string })[]} approvals
 * @param {string} slug
 * @param {Date} at
 */
export function cecHoursOn(approvals, slug, at) {
  const key = slug.trim().toLowerCase();
  const entry = approvals.find((e) => e?.slug?.trim().toLowerCase() === key);
  return cecWindowCovering(entry, at)?.approvedHours ?? null;
}
