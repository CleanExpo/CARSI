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
import { seedQuizPaths } from '../src/lib/lms/quiz-seed';

const __dirname = dirname(fileURLToPath(import.meta.url));
const QUIZZES_PATH = join(__dirname, '..', 'data', 'seed', 'floor-care-quizzes.json');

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
