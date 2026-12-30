/**
 * Generic seeder for structured, auto-marked course quizzes from any
 * `*.quizzes.json` file shaped like `data/seed/floor-care-quizzes.json` /
 * `data/seed/assessment-drafts/<slug>.quizzes.json` (WS2b, GP-445/GP-446):
 * `{ courseSlug, quizzes: [{ quizId, title, passPercentage, attemptsAllowed,
 * questions: [{ questionText, options[], correctIndex, points }] }] }`.
 *
 * Replaces the need for a bespoke per-course seed script (e.g.
 * `seed-floor-care-quizzes.ts`) going forward — this script is logically
 * identical to those, generalised to take the JSON path as an argument
 * instead of hardcoding it. Existing bespoke scripts are untouched and keep
 * working; use this one for any new course quiz batch instead of
 * copy-pasting another bespoke script.
 *
 * A file marked draft, or kept in assessment-drafts/, is refused unless `--allow-draft` is passed
 * after sign-off. Other extra fields in the JSON (e.g. `note`, `sourceGaps`,
 * `sourceRef`, `lessonTitle`) are ignored, same as the bespoke scripts —
 * only `courseSlug`, `quizzes[].quizId/title/passPercentage/attemptsAllowed`,
 * and `questions[].questionText/options/correctIndex/points` are read.
 *
 * Idempotent: upserts each quiz by its stable `quizId` and replaces its
 * questions, so re-running against an unchanged file is a no-op.
 *
 * Usage (run AFTER `db:seed-courses` has created the target course(s)):
 *   DATABASE_URL="postgresql://..." npm run db:seed-assessment-draft -- --file=data/seed/floor-care-quizzes.json
 *   DATABASE_URL="postgresql://..." npm run db:seed-assessment-draft -- --dir=<folder> --allow-draft
 *
 * A folder is written all together or not at all, and every quiz in it must be opened by a lesson of
 * its course. Do not point --dir at data/seed/assessment-drafts/: most drafts there have no quiz
 * lesson yet, so the whole folder is refused.
 *
 * `--file=<path>` seeds a single quizzes JSON file (relative to the repo root, or absolute).
 * `--dir=<path>` seeds every `*.quizzes.json` file directly inside that directory.
 * Exactly one of `--file` / `--dir` must be given.
 */
import 'dotenv/config';

import { readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

import { prisma } from '../src/lib/prisma';
import { seedQuizPaths } from '../src/lib/lms/quiz-seed';

function resolvePath(path: string): string {
  return isAbsolute(path) ? path : join(process.cwd(), path);
}

function resolveTargetFiles(): string[] {
  const fileFlag = process.argv.find((a) => a.startsWith('--file='));
  const dirFlag = process.argv.find((a) => a.startsWith('--dir='));

  if (fileFlag && dirFlag) {
    throw new Error('Pass only one of --file=<path> or --dir=<path>, not both.');
  }

  if (fileFlag) {
    return [resolvePath(fileFlag.slice('--file='.length))];
  }

  if (dirFlag) {
    const dirPath = resolvePath(dirFlag.slice('--dir='.length));
    const files = readdirSync(dirPath)
      .filter((name) => name.endsWith('.quizzes.json'))
      .sort()
      .map((name) => join(dirPath, name));
    if (files.length === 0) {
      throw new Error(`No *.quizzes.json files found in "${dirPath}".`);
    }
    return files;
  }

  throw new Error(
    'Missing required argument. Usage: npm run db:seed-assessment-draft -- --file=<path> | --dir=<path>'
  );
}

async function main() {
  const { quizzes, courses } = await seedQuizPaths(prisma, resolveTargetFiles(), process.argv);
  console.log(`Done. Seeded ${quizzes} quiz(zes) across ${courses.length} file(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
