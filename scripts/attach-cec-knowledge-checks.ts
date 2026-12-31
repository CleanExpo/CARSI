/**
 * Add the missing course knowledge check to the three CEC courses whose paid learners are stuck
 * at 100% of lessons (GP-827). Logic and pinned targets: src/lib/lms/knowledge-check.ts.
 *
 * Dry run by default: reads the course and prints what would be written, or why it refuses.
 * It never opens a write transaction. `--apply` writes every selected course in ONE transaction
 * (all or nothing) and reads the result back. Running `--apply` is the founder's approval of the
 * quiz content; it is run against production only with the founder's go-ahead.
 *
 * The database is taken from DATABASE_URL in the environment only. This script deliberately does
 * not load `.env` (the CARSI `.env` defines DATABASE_URL twice). Use a dedicated env file:
 *   npx tsx --env-file=<env file with one DATABASE_URL> scripts/attach-cec-knowledge-checks.ts --all
 *   npx tsx --env-file=<env file with one DATABASE_URL> scripts/attach-cec-knowledge-checks.ts --all --apply
 *
 * After it runs, a stuck learner opens the course, takes "Course knowledge check" in the final
 * module, passes, and presses Continue. That records the quiz lesson and completes the course.
 */
import { join } from 'node:path';

import {
  KNOWLEDGE_CHECK_TARGETS,
  applyKnowledgeCheck,
  describePlan,
  knowledgeCheckFileName,
  planKnowledgeCheck,
  readCourseSnapshot,
  type KnowledgeCheckTarget,
  type KnowledgeCheckWriteDb,
} from '../src/lib/lms/knowledge-check';
import { loadQuizzesFile } from '../src/lib/lms/quiz-seed';
import { requireOldCreditEnded } from './lib/old-credit-hold.mjs';

const USAGE = 'Usage: attach-cec-knowledge-checks.ts (--all | --slug=<slug> ...) [--apply]';

function parseArgs(argv: readonly string[]): { targets: KnowledgeCheckTarget[]; apply: boolean } {
  let all = false;
  let apply = false;
  const slugs: string[] = [];
  for (const arg of argv) {
    if (arg === '--all') all = true;
    else if (arg === '--apply') apply = true;
    else if (arg.startsWith('--slug=')) slugs.push(arg.slice('--slug='.length));
    else throw new Error(`Unknown argument "${arg}".\n${USAGE}`);
  }
  if (all === (slugs.length > 0)) throw new Error(`Pass --all or one or more --slug=<slug>.\n${USAGE}`);
  if (all) return { targets: [...KNOWLEDGE_CHECK_TARGETS], apply };
  const targets = slugs.map((s) => {
    const t = KNOWLEDGE_CHECK_TARGETS.find((x) => x.slug === s);
    if (!t) throw new Error(`"${s}" is not a knowledge-check target. Targets: ${KNOWLEDGE_CHECK_TARGETS.map((x) => x.slug).join(', ')}`);
    return t;
  });
  return { targets, apply };
}

function databaseHost(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) throw new Error('DATABASE_URL is not set. Pass a dedicated env file with --env-file.');
  try {
    const url = new URL(raw);
    return `${url.hostname}:${url.port || '5432'}${url.pathname}`;
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }
}

let committed = false;

async function main(): Promise<number> {
  const { targets, apply } = parseArgs(process.argv.slice(2));
  const host = databaseHost();
  if (apply) requireOldCreditEnded(targets.map((t) => t.slug));
  const seedDir = join(process.cwd(), 'data', 'seed');
  const files = targets.map((t) => loadQuizzesFile(join(seedDir, knowledgeCheckFileName(t.slug))));

  const { prisma } = await import('../src/lib/prisma');
  try {
    console.log(`Database: ${host} (${apply ? 'APPLY: will write' : 'dry run: reads only'})`);
    let refused = false;
    for (const [i, target] of targets.entries()) {
      const result = planKnowledgeCheck(target, files[i]!, await readCourseSnapshot(prisma, target));
      if (result.ok) describePlan(result.plan).forEach((l) => console.log(l));
      else {
        refused = true;
        console.error(`REFUSED ${target.slug}:`);
        result.reasons.forEach((r) => console.error(`  - ${r}`));
      }
    }
    if (refused) {
      console.error('Nothing was written.');
      return 1;
    }
    if (!apply) {
      console.log('Dry run only. Re-run with --apply to write all of the above in one transaction.');
      return 0;
    }

    // One transaction for every target, so a refusal or failure on any course writes nothing.
    // Prisma's default interactive-transaction timeout is 5 s; --all runs about 30 awaited
    // statements per course (~800 in all), so the default would roll back over a remote link.
    // 5 minutes covers ~350 ms per statement; maxWait covers pool contention at the start.
    await prisma.$transaction(
      async (tx) => {
        for (const [i, target] of targets.entries()) {
          await applyKnowledgeCheck(tx as unknown as KnowledgeCheckWriteDb, target, files[i]!);
        }
      },
      { maxWait: 15_000, timeout: 300_000 }
    );
    committed = true;

    for (const [i, target] of targets.entries()) {
      const expectedQuestions = files[i]!.quizzes[0]!.questions.length;
      const quiz = await prisma.lmsQuiz.findUnique({
        where: { id: target.quizId },
        select: { courseId: true, _count: { select: { questions: true } } },
      });
      const lesson = await prisma.lmsLesson.findUnique({
        where: { id: target.lessonId },
        select: { contentType: true, contentBody: true, module: { select: { courseId: true } } },
      });
      const ok =
        quiz?.courseId === target.courseId &&
        quiz._count.questions === expectedQuestions &&
        lesson?.contentType === 'quiz' &&
        lesson.contentBody === target.quizId &&
        lesson.module.courseId === target.courseId;
      console.log(
        `${ok ? 'WRITTEN' : 'READBACK MISMATCH'} ${target.slug}: quiz with ${quiz?._count.questions ?? 0} of ${expectedQuestions} questions, ` +
          `lesson ${lesson ? 'present' : 'missing'}`
      );
      if (!ok) return 1;
    }
    return 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    console.error(
      committed
        ? 'The write COMMITTED; the read-back failed. Check the courses read-only before re-running (a re-run is refused).'
        : 'Nothing was written (the transaction rolled back, or no write had started).'
    );
    process.exit(1);
  }
);
