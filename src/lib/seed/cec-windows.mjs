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
 * "YYYY-MM-DD" and a real day. A time without a zone means a different moment on each machine, and
 * 30 February silently becomes 2 March; either would move the end of an approval.
 *
 * @param {unknown} value
 * @returns {value is string}
 */
export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}

/**
 * One CEC is one whole hour, so 1.5 is not an approval, and nor is a number too big to be exact.
 *
 * @param {unknown} value
 * @returns {value is number}
 */
export function isCecHours(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

/** @param {unknown} value */
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** @param {unknown} slug */
export const slugKey = (slug) => (typeof slug === 'string' ? slug.trim().toLowerCase() : '');

/**
 * Every readable approval window on an entry, oldest first: the earlier ones in `priorPeriods` and,
 * while the entry is approved, the current one. FAIL-CLOSED, by the same rules as `check:cec`: a
 * window without whole hours, or without two real dates in order, is dropped, because "we do not
 * know when it applies" must not support a CEC claim. When `priorPeriods` is not a list of records
 * the entry as a whole cannot be trusted, so it has no windows at all.
 *
 * @param {Entry | null | undefined} entry
 * @returns {CecCreditWindow[]}
 */
export function cecCreditWindows(entry) {
  if (!isRecord(entry)) return [];
  const prior = entry?.priorPeriods ?? [];
  if (!Array.isArray(prior) || !prior.every(isRecord)) return [];
  /** @type {CecCreditWindow[]} */
  const windows = [];
  for (const p of [...prior, ...(entry?.status === 'approved' ? [entry] : [])]) {
    const { approvedHours, approvedAt, expiresAt, iicrcReference } = p;
    if (!isCecHours(approvedHours) || !isCalendarDate(approvedAt) || !isCalendarDate(expiresAt)) continue;
    const from = Date.parse(approvedAt);
    const to = Date.parse(expiresAt);
    if (from < to) {
      windows.push({ approvedHours, approvedAt, expiresAt, iicrcReference: iicrcReference ?? '', from, to });
    }
  }
  return windows.sort((a, b) => a.from - b.from);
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
 * Whether an approval of this course still runs at `at` or is yet to start: the question for a rule
 * that must hold before credit begins, not only while it runs.
 *
 * @param {Entry | null | undefined} entry
 * @param {Date} at
 */
export function hasCreditToCome(entry, at) {
  return cecCreditWindows(entry).some((w) => at.getTime() < w.to);
}

/**
 * The hours a course may claim at `at`, or null: the question every checker asks.
 *
 * @param {readonly (Entry & { slug: string })[]} approvals
 * @param {string} slug
 * @param {Date} at
 */
export function cecHoursOn(approvals, slug, at) {
  const key = slugKey(slug);
  const entry = key ? approvals.find((e) => slugKey(e?.slug) === key) : undefined;
  return cecWindowCovering(entry, at)?.approvedHours ?? null;
}
