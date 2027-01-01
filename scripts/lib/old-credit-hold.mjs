/**
 * Stops a rewritten course being loaded while the old version's IICRC credit is still in force.
 *
 * When a course is rewritten, data/seed/cec-approvals.json keeps the old approval in
 * `priorPeriods` until its end date and marks the course itself as not approved. Until that end
 * date, a learner who finishes the course still earns the old version's credit. Loading the new
 * lessons early would give that credit for text the IICRC has not approved.
 *
 * Every script that can write lessons or quizzes to a live database calls requireOldCreditEnded();
 * old-credit-hold.test.mjs fails if one does not. db/ops/course_load.py holds the same rule in
 * Python (`old_credit_holds`). A database on this computer is exempt: tests load every course into
 * an empty one. Not covered: a person editing a lesson in the admin, and a db/ops/write SQL file.
 * Each of those is a deliberate, reviewed change to named lessons, not a course load.
 *
 * A file's course name is not proof of where its rows live. Scripts that take a quiz or lesson id
 * from a data file also call requireIdsInCourse(), so an id that belongs to another course is
 * refused. seed-all-quizzes.ts is the exception: src/lib/lms/quiz-seed.ts makes its own check.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { notLocalReason } from './local-database-only.mjs';

const APPROVALS = fileURLToPath(new URL('../../data/seed/cec-approvals.json', import.meta.url));
const norm = (slug) =>
  String(slug ?? '')
    .trim()
    .toLowerCase();

/** Text only: a date inside a list is not a date. */
const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** A real day written YYYY-MM-DD. JavaScript would read 30 February as 2 March. */
function isDate(day) {
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day;
}

/**
 * The end date of the old approval still in force for this course, or null when it may be loaded.
 * Credit ends at 00:00 UTC on `expiresAt`, the same moment as src/lib/seed/cec-approvals.ts.
 * A date that is missing, empty or cannot be read counts as still in force, and so does a
 * `priorPeriods` that is empty or not a list. A new approval lifts the hold only once it has started.
 */
export function oldCreditEnds(approvals, slug, now = new Date()) {
  // A course listed twice is held if either entry holds it, whichever comes first.
  const ends = approvals
    .filter((a) => norm(a?.slug) === norm(slug))
    .map((entry) => entryEnds(entry, now))
    .filter(Boolean);
  return ends.sort().at(-1) ?? null;
}

function entryEnds(entry, now) {
  if (entry.priorPeriods == null) return null;
  const started = text(entry.approvedAt);
  if (
    entry.status === 'approved' &&
    isDate(started) &&
    now.getTime() >= Date.parse(`${started}T00:00:00Z`)
  ) {
    return null;
  }
  // Empty or not a list: one period that cannot be read.
  const listed = Array.isArray(entry.priorPeriods) && entry.priorPeriods.length > 0;
  const open = (listed ? entry.priorPeriods : [null])
    .map((p) => text(p?.expiresAt) || 'an unknown date')
    .filter((end) => !(isDate(end) && now.getTime() >= Date.parse(`${end}T00:00:00Z`)));
  return open.sort().at(-1) ?? null;
}

/**
 * Ends the process before anything is written if any of these courses is still held. Pass 'all'
 * when the script picks its courses from the database, so every held course is in question.
 */
export function requireOldCreditEnded(
  slugs,
  databaseUrl = process.env.DATABASE_URL,
  now = new Date()
) {
  if (!notLocalReason(databaseUrl)) return;
  const { approvals } = JSON.parse(readFileSync(APPROVALS, 'utf8'));
  const held = (slugs === 'all' ? approvals.map((a) => a.slug) : slugs)
    .map((slug) => [slug, oldCreditEnds(approvals, slug, now)])
    .filter(([, end]) => end);
  if (!held.length) return;
  console.error(
    'refusing: the old version of these courses still earns IICRC credit, so the rewritten lessons ' +
      `cannot be loaded yet. NOTHING was written.\n` +
      held
        .map(([slug, end]) => `    ${slug}: load from 00:00 UTC (10 am Brisbane) on ${end}`)
        .join('\n')
  );
  process.exit(1);
}

/**
 * Ends the process before anything is written if any of these ids already belongs to a different
 * course in the database, or is given to two courses in the same run. `wanted` is a list of
 * { slug, quizIds, lessonIds, savedLessonIds, moduleIds, assessmentIds }; a lesson in savedLessonIds
 * must already exist. Course names are compared exactly, as the database does. Applies to a local
 * database too: moving a row between courses is a wrong file wherever it happens.
 */
export async function requireIdsInCourse(db, wanted) {
  const wrong = [];
  const givenTo = new Map();
  const inCourse = { id: true, course: { select: { slug: true } } };
  const find = (table, ids, select) =>
    ids?.length ? table().findMany({ where: { id: { in: ids } }, select }) : [];
  for (const { slug, ...ids } of wanted) {
    for (const [kind, list] of Object.entries(ids)) {
      for (const id of list) {
        const first = givenTo.get(`${kind} ${id}`) ?? slug;
        givenTo.set(`${kind} ${id}`, first);
        if (first !== slug) wrong.push(`    ${id}: given to both ${first} and ${slug}`);
      }
    }
    const saved = ids.savedLessonIds ?? [];
    const lessons = await find(() => db.lmsLesson, [...(ids.lessonIds ?? []), ...saved], {
      id: true,
      module: { select: { course: { select: { slug: true } } } },
    });
    const own = async (kind, table, list) =>
      (await find(table, list, inCourse)).map((row) => [kind, row.id, row.course.slug]);
    const found = [
      ...lessons.map((l) => ['lesson', l.id, l.module.course.slug]),
      ...(await own('quiz', () => db.lmsQuiz, ids.quizIds)),
      ...(await own('module', () => db.lmsModule, ids.moduleIds)),
      ...(await own('assessment', () => db.lmsPracticalAssessment, ids.assessmentIds)),
    ];
    for (const id of saved) {
      if (!lessons.some((l) => l.id === id)) wrong.push(`    lesson ${id}: not in this database`);
    }
    for (const [kind, id, owner] of found) {
      if (owner !== slug) wrong.push(`    ${kind} ${id}: in ${owner}, not ${slug}`);
    }
  }
  if (!wrong.length) return;
  console.error(
    `refusing: these ids are missing or belong to another course. NOTHING was written.\n${wrong.join('\n')}`
  );
  process.exit(1);
}

/**
 * For an upsert whose `where` names the course as well as the id. When another process has put that
 * id in a different course since the check above, Postgres changes nothing and Prisma returns null
 * without an error. Call this before writing any question or rubric under that id.
 */
export function requireSaved(row, id) {
  if (!row) throw new Error(`${id} now belongs to another course, so it was not written.`);
}
