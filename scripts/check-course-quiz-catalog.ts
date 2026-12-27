#!/usr/bin/env npx tsx
/**
 * Repo-only go-live guard: catalogue quiz lessons, meta.quizFile, and QUIZ_FILES stay aligned.
 *
 * Usage:
 *   npx tsx scripts/check-course-quiz-catalog.ts
 *   npx tsx scripts/check-course-quiz-catalog.ts --slug=carpet-cleaning-fundamentals
 *
 * Exit 0 when every checked course passes; 1 when any alignment or resolver error (incl. draft
 * quiz status without --allow-draft semantics — draft blocks production quiz seed by design).
 */
import { readFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import { QUIZ_FILES, isDraftStatus, resolveQuizFilesForSlug } from '../src/lib/lms/quiz-seed';

export const DEFAULT_RELEASE_SLUGS = [
  'level-2-mould-remediation-30ee3492',
  'carpet-cleaning-fundamentals',
  'psychrometry-building-science-for-drying',
  'asthma-and-allergy-course',
] as const;

const SEED_DIR = join(process.cwd(), 'data', 'seed');

type CatalogCourse = {
  slug: string;
  meta?: { quizFile?: string };
  modules?: { lessons?: { contentType?: string; contentBody?: string | null }[] }[];
};

function quizIdsFromCatalog(course: CatalogCourse): string[] {
  const ids: string[] = [];
  for (const mod of course.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      if (lesson.contentType !== 'quiz') continue;
      const body = String(lesson.contentBody ?? '').trim();
      if (/^[0-9a-f-]{36}$/i.test(body)) ids.push(body);
    }
  }
  return ids.sort();
}

export function checkCourseQuizCatalog(
  slug: string,
  courses: CatalogCourse[],
  seedDir = SEED_DIR
): string[] {
  const errors: string[] = [];
  const course = courses.find((c) => c.slug === slug);
  if (!course) {
    errors.push(`${slug}: not in data/seed/courses-catalog.json`);
    return errors;
  }

  const metaFile = course.meta?.quizFile;
  if (metaFile) {
    const base = basename(metaFile);
    const onDisk = join(seedDir, base);
    if (!existsSync(onDisk) && !metaFile.includes('assessment-drafts/')) {
      errors.push(`${slug}: meta.quizFile ${metaFile} is missing on disk`);
    }
    if (base.endsWith('-quiz.json') || base.endsWith('.quizzes.json')) {
      if (!(QUIZ_FILES as readonly string[]).includes(base)) {
        errors.push(
          `${slug}: meta.quizFile ${base} is not on QUIZ_FILES in src/lib/lms/quiz-seed.ts (db:seed-quizzes --slug will refuse)`
        );
      }
    }
  }

  const lessonIds = quizIdsFromCatalog(course);
  if (lessonIds.length === 0 && metaFile) {
    errors.push(
      `${slug}: meta.quizFile is set but the catalogue has no quiz lessons (contentBody = quiz uuid)`
    );
  }

  try {
    const resolved = resolveQuizFilesForSlug(slug, seedDir, { allowDraft: false });
    const fileIds = resolved
      .flatMap((r) => r.file.quizzes.map((q) => q.quizId))
      .sort();
    if (
      lessonIds.length > 0 &&
      (lessonIds.length !== fileIds.length || lessonIds.some((id, i) => id !== fileIds[i]))
    ) {
      errors.push(
        `${slug}: catalogue quiz lesson ids [${lessonIds.join(', ')}] do not match quiz file ids [${fileIds.join(', ')}]`
      );
    }
    for (const r of resolved) {
      if (isDraftStatus(r.file.status)) {
        errors.push(
          `${slug}: ${basename(r.path)} has status "${r.file.status}" — SME/founder sign-off required before production quiz seed (do not use --allow-draft as approval)`
        );
      }
    }
  } catch (e) {
    errors.push(`${slug}: ${e instanceof Error ? e.message : String(e)}`);
  }

  return errors;
}

function main(): number {
  const slugArg = process.argv.find((a) => a.startsWith('--slug='))?.slice('--slug='.length);
  const slugs = slugArg ? [slugArg] : [...DEFAULT_RELEASE_SLUGS];
  const catalog = JSON.parse(
    readFileSync(join(SEED_DIR, 'courses-catalog.json'), 'utf8')
  ) as { courses: CatalogCourse[] };

  const allErrors: string[] = [];
  for (const slug of slugs) {
    allErrors.push(...checkCourseQuizCatalog(slug, catalog.courses));
  }

  if (allErrors.length) {
    console.error('check-course-quiz-catalog: FAILED\n');
    for (const e of allErrors) console.error(`  ✗ ${e}`);
    console.error('');
    return 1;
  }

  console.log(`check-course-quiz-catalog: OK (${slugs.join(', ')})`);
  return 0;
}

if (process.argv[1]?.includes('check-course-quiz-catalog')) {
  process.exitCode = main();
}