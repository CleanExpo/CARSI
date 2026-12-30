/**
 * Seed structured, auto-marked quizzes for the floor-care onboarding course from
 * `data/seed/floor-care-quizzes.json`.
 *
 * The course's "Knowledge check" lessons are seeded (by `db:seed-courses`) with
 * `contentType: 'quiz'` and `contentBody` = the quiz UUID. This script creates the matching
 * `LmsQuiz` + `LmsQuizQuestion` rows so the lesson player renders them via `QuizPlayer`.
 *
 * Idempotent: upserts each quiz by its stable id and replaces its questions.
 *
 * Run AFTER the catalog seed:
 *   DATABASE_URL="postgresql://..." npm run db:seed-courses
 *   DATABASE_URL="postgresql://..." npm run db:seed-floor-care-quizzes
 */
import 'dotenv/config';

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prisma } from '../src/lib/prisma';
import { writeQuizQuestions } from '../src/lib/lms/quiz-explanation-carry';
import { preflightQuizFiles } from '../src/lib/lms/quiz-seed';

const __dirname = dirname(fileURLToPath(import.meta.url));
const QUIZZES_PATH = join(__dirname, '..', 'data', 'seed', 'floor-care-quizzes.json');

async function main() {
  // Refuses an unsigned draft, and a broken file, before anything is written.
  const [{ file: parsed }] = preflightQuizFiles([QUIZZES_PATH], {
    allowDraft: process.argv.includes('--allow-draft'),
  });

  const course = await prisma.lmsCourse.findUnique({
    where: { slug: parsed.courseSlug },
    select: { id: true },
  });
  if (!course) {
    throw new Error(
      `Course "${parsed.courseSlug}" not found. Run ` +
        `"npm run db:seed-courses -- --slug=${parsed.courseSlug} --apply" first.`
    );
  }

  let seeded = 0;
  for (const quiz of parsed.quizzes) {
    await prisma.lmsQuiz.upsert({
      where: { id: quiz.quizId },
      create: {
        id: quiz.quizId,
        courseId: course.id,
        title: quiz.title,
        passPercentage: quiz.passPercentage,
        attemptsAllowed: quiz.attemptsAllowed,
      },
      update: {
        courseId: course.id,
        title: quiz.title,
        passPercentage: quiz.passPercentage,
        attemptsAllowed: quiz.attemptsAllowed,
      },
    });

    // Replace questions so re-runs stay in sync with the JSON.
    // Unchanged questions keep their ids; authored explanations are never erased.
    await writeQuizQuestions(prisma, quiz.quizId, quiz.questions);
    seeded += 1;
  }

  console.log(`Seeded ${seeded} floor-care quizzes for course "${parsed.courseSlug}".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
