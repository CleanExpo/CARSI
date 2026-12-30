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
 *   DATABASE_URL="postgresql://..." npm run db:seed-assessment-draft -- --dir=data/seed/assessment-drafts --allow-draft
 *
 * `--file=<path>` seeds a single quizzes JSON file (relative to the repo root, or absolute).
 * `--dir=<path>` seeds every `*.quizzes.json` file directly inside that directory.
 * Exactly one of `--file` / `--dir` must be given.
 */
import 'dotenv/config';

import { readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

import { prisma } from '../src/lib/prisma';
import { writeQuizQuestions } from '../src/lib/lms/quiz-explanation-carry';
import { preflightQuizFiles, type QuizzesFile } from '../src/lib/lms/quiz-seed';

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

async function findCourseId(path: string, parsed: QuizzesFile): Promise<string> {
  const course = await prisma.lmsCourse.findUnique({
    where: { slug: parsed.courseSlug },
    select: { id: true },
  });
  if (!course) {
    throw new Error(
      `Course "${parsed.courseSlug}" not found (from "${path}"). Run ` +
        `"npm run db:seed-courses -- --slug=${parsed.courseSlug} --apply" first.`
    );
  }
  return course.id;
}

async function seedFile(path: string, parsed: QuizzesFile, courseId: string): Promise<number> {
  let seeded = 0;
  for (const quiz of parsed.quizzes) {
    await prisma.lmsQuiz.upsert({
      where: { id: quiz.quizId },
      create: {
        id: quiz.quizId,
        courseId,
        title: quiz.title,
        passPercentage: quiz.passPercentage,
        attemptsAllowed: quiz.attemptsAllowed,
      },
      update: {
        courseId,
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

  console.log(`Seeded ${seeded} quiz(zes) for course "${parsed.courseSlug}" from "${path}".`);
  return seeded;
}

async function main() {
  // Every file and every course is checked before the first write, so a refusal writes nothing.
  const allowDraft = process.argv.includes('--allow-draft');
  const checked = preflightQuizFiles(resolveTargetFiles(), { allowDraft });
  const targets: { path: string; file: QuizzesFile; courseId: string }[] = [];
  for (const { path, file } of checked) {
    targets.push({ path, file, courseId: await findCourseId(path, file) });
  }

  let totalSeeded = 0;
  for (const { path, file, courseId } of targets) {
    totalSeeded += await seedFile(path, file, courseId);
  }
  console.log(`Done. Seeded ${totalSeeded} quiz(zes) across ${targets.length} file(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
