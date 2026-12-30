/**
 * Seed the structured, auto-marked knowledge-check quiz for the "Commercial Floor Care for
 * Schools & Childcare Contracts" course from `data/seed/commercial-floor-care-quiz.json`.
 *
 * The course's "Knowledge check" lesson is seeded (by `db:seed-courses`) with `contentType: 'quiz'`
 * and `contentBody` = the quiz UUID. This script creates the matching `LmsQuiz` +
 * `LmsQuizQuestion` rows so the lesson player renders them via `QuizPlayer`. Mirrors
 * `seed-h5-bird-flu-quiz.ts`.
 *
 * Idempotent: upserts the quiz by its stable id and replaces its questions.
 *
 * Do not run until founder/SME content sign-off is recorded — the course itself is seeded with
 * `isPublished: false`, so seeding this quiz does not make the course visible.
 *
 * Run AFTER the catalog seed:
 *   DATABASE_URL="postgresql://..." npm run db:seed-courses
 *   DATABASE_URL="postgresql://..." npm run db:seed-commercial-floor-care-quiz
 */
import 'dotenv/config';

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prisma } from '../src/lib/prisma';
import { seedQuizPaths } from '../src/lib/lms/quiz-seed';

const __dirname = dirname(fileURLToPath(import.meta.url));
const QUIZZES_PATH = join(__dirname, '..', 'data', 'seed', 'commercial-floor-care-quiz.json');

async function main() {
  const { quizzes, courses } = await seedQuizPaths(prisma, [QUIZZES_PATH], process.argv);
  console.log(`Seeded ${quizzes} quiz(zes) for course "${courses[0]}".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
