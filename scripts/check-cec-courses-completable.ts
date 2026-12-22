/**
 * Read-only: list every PUBLISHED course that a learner cannot complete because it is on the IICRC
 * CEC approvals register (so completion needs a passed assessment, GP-432) and has no quiz a learner can reach
 * (GP-827). The rule is the publish gate's own `assessmentBlockers`, called, not copied.
 *
 * The publish gate stops a new course going live this way; this finds the ones that were already
 * live before it existed. Exit 1 when any is found, 0 when none, 2 on error.
 *
 *   npx tsx --env-file=<env file with one DATABASE_URL> scripts/check-cec-courses-completable.ts
 *
 * The database comes from DATABASE_URL only (this script does not load `.env`); it never writes.
 */
import { assessmentBlockers } from '../src/lib/admin/course-publish-gate';
import { isPublishedCourseStatus } from '../src/lib/courses/course-status';
import { courseWithCurriculum } from '../src/lib/server/course-catalog-sync';

async function main(): Promise<number> {
  if (!process.env.DATABASE_URL?.trim()) throw new Error('DATABASE_URL is not set. Pass an env file with --env-file.');
  const { prisma } = await import('../src/lib/prisma');
  try {
    const courses = await prisma.lmsCourse.findMany({ include: courseWithCurriculum, orderBy: { slug: 'asc' } });
    const live = courses.filter((c) => isPublishedCourseStatus(c.status) && c.isPublished === true);
    const stuck = live.filter((c) => assessmentBlockers(c).length > 0);
    for (const c of stuck) console.log(`NOT COMPLETABLE ${c.slug}`);
    console.log(`${live.length} published course(s) checked; ${stuck.length} cannot be completed by a learner.`);
    return stuck.length > 0 ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(2);
  }
);
