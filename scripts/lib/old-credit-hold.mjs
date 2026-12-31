/**
 * Stops a rewritten course being loaded while the old version's IICRC credit is still in force.
 *
 * When a course is rewritten, data/seed/cec-approvals.json keeps the old approval in
 * `priorPeriods` until its end date and marks the course itself as not approved. Until that end
 * date, a learner who finishes the course still earns the old version's credit. Loading the new
 * lessons early would give that credit for text the IICRC has not approved.
 *
 * Every script that can write lessons or quizzes to a live database calls requireOldCreditEnded().
 * db/ops/course_load.py holds the same rule in Python (`old_credit_ends`). A database on this
 * computer is exempt: tests load every course into an empty one.
 */
import { readFileSync } from 'node:fs';

import { notLocalReason } from './local-database-only.mjs';

const APPROVALS = 'data/seed/cec-approvals.json';
const norm = (slug) => String(slug ?? '').trim().toLowerCase();

/**
 * The end date of the old approval still in force for this course, or null when it may be loaded.
 * Credit ends at 00:00 UTC on `expiresAt`, the same moment as src/lib/seed/cec-approvals.ts.
 * A date that cannot be read counts as still in force.
 */
export function oldCreditEnds(approvals, slug, now = new Date()) {
  const entry = approvals.find((a) => norm(a?.slug) === norm(slug));
  if (!entry || entry.status === 'approved') return null;
  const open = (entry.priorPeriods ?? [])
    .map((p) => String(p?.expiresAt ?? 'an unknown date'))
    .filter((end) => !(now.getTime() >= new Date(`${end}T00:00:00Z`).getTime()));
  return open.sort().at(-1) ?? null;
}

/** Ends the process before anything is written if any of these courses is still held. */
export function requireOldCreditEnded(slugs, databaseUrl = process.env.DATABASE_URL, now = new Date()) {
  if (!notLocalReason(databaseUrl)) return;
  const { approvals } = JSON.parse(readFileSync(APPROVALS, 'utf8'));
  const held = slugs
    .map((slug) => [slug, oldCreditEnds(approvals, slug, now)])
    .filter(([, end]) => end);
  if (!held.length) return;
  console.error(
    'refusing: the old version of these courses still earns IICRC credit, so the rewritten lessons ' +
      `cannot be loaded yet. NOTHING was written.\n` +
      held.map(([slug, end]) => `    ${slug}: load from 00:00 UTC (10 am Brisbane) on ${end}`).join('\n')
  );
  process.exit(1);
}
