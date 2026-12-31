/**
 * Seed a deterministic E2E test student into Postgres so Playwright can perform a
 * REAL login (real `auth_token` JWT cookie) and exercise the middleware-protected
 * /dashboard tree against real data.
 *
 * Creates / upserts:
 *   - LmsUser  student@carsi.com.au / student123 (bcrypt-hashed via the SAME
 *     hashPassword the login route uses, so `authenticateWithPassword` succeeds).
 *   - A `student` role row + LmsUserRole link (best-effort; role also set on the
 *     user column so session-role resolution works even without the join row).
 *   - An active LmsEnrollment against the FIRST seeded catalogue course, so the
 *     lesson player (`getLessonContextForStudent` requires an enrollment) and the
 *     student dashboard render real enrolled-course content.
 *   - A one-question knowledge-check quiz and its quiz lesson at the end of that course's
 *     first module (the catalogue seed carries no quizzes), so the browser journey can open
 *     a real quiz in the course player.
 *
 * Idempotent: safe to re-run. Reads the course/lesson IDs from the same
 * `data/seed/courses-catalog.json` snapshot used by `db:seed-courses`, so it must
 * run AFTER the catalogue seed (the enrolled course must already exist).
 *
 * Usage (target DB):
 *   DATABASE_URL="postgresql://..." npx tsx scripts/seed-e2e-user.ts
 *
 * Loads `.env` when present via dotenv/config.
 */
import 'dotenv/config';

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prisma } from '../src/lib/prisma';
import { hashPassword, setPasswordEndingSessions } from '../src/lib/server/lms-auth';
import type { CoursesCatalogFile } from '../src/lib/seed/courses-catalog-types';
import { isCoursesCatalogFile } from '../src/lib/seed/courses-catalog-types';
import { requireIdsInCourse, requireOldCreditEnded } from './lib/old-credit-hold.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = join(__dirname, '..', 'data', 'seed', 'courses-catalog.json');

/** Kept in sync with TEST_STUDENT in e2e/pre-production.spec.ts. */
const E2E_STUDENT = {
  id: 'e2e00000-0000-4000-8000-000000000001',
  email: 'student@carsi.com.au',
  password: 'student123',
  fullName: 'James Wilson',
} as const;

/** Stable enrollment id so re-runs upsert rather than duplicate. */
const E2E_ENROLLMENT_ID = 'e2e00000-0000-4000-8000-000000000002';

/** Kept in sync with E2E_QUIZ in e2e/pre-production.spec.ts. */
const E2E_QUIZ = {
  quizId: 'e2e00000-0000-4000-8000-000000000003',
  lessonId: 'e2e00000-0000-4000-8000-000000000004',
  questionId: 'e2e00000-0000-4000-8000-000000000005',
  questionText: 'Which unit does CARSI use for the volume of a room?',
  options: ['Cubic metres (m³)', 'Cubic feet'],
} as const;

function loadCatalog(): CoursesCatalogFile {
  const raw = readFileSync(CATALOG_PATH, 'utf8');
  const data = JSON.parse(raw) as unknown;
  if (!isCoursesCatalogFile(data)) {
    throw new Error(
      'Invalid courses-catalog.json: cannot resolve a course to enrol the E2E user in.'
    );
  }
  return data;
}

async function ensureStudentRole(userId: string): Promise<void> {
  try {
    const role = await prisma.lmsRole.upsert({
      where: { name: 'student' },
      create: { name: 'student', description: 'Student' },
      update: {},
    });
    await prisma.lmsUserRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {},
    });
  } catch (e) {
    // Role wiring is best-effort: the user's `role` column ('student') already
    // drives session-role resolution. Don't fail the seed on a race/duplicate.
    console.warn(
      '[seed-e2e-user] student role wiring skipped:',
      e instanceof Error ? e.message : e
    );
  }
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }

  const catalog = loadCatalog();
  const course = catalog.courses[0];
  if (!course) {
    console.error(
      'No courses in catalogue. Run `npm run db:seed-courses -- --all --apply` first so the ' +
        'E2E user has a course to enrol in.'
    );
    process.exit(1);
  }

  // It writes a quiz and a lesson into that course, and moves the quiz out of any other.
  requireOldCreditEnded([course.slug]);
  const owner = await prisma.lmsQuiz.findUnique({
    where: { id: E2E_QUIZ.quizId },
    select: { course: { select: { slug: true } } },
  });
  if (owner) requireOldCreditEnded([owner.course.slug]);
  await requireIdsInCourse(prisma, [
    { slug: course.slug, moduleIds: course.modules.slice(0, 1).map((m) => m.id) },
  ]);

  const hashedPassword = await hashPassword(E2E_STUDENT.password);

  // Create or update the test user by email (the unique login key). Always reset the
  // password hash + active flags so a re-run guarantees a working login. GP-760: resetting the
  // password of an existing row goes through setPasswordEndingSessions (it ends older sessions).
  const profile = {
    fullName: E2E_STUDENT.fullName,
    isActive: true,
    isVerified: true,
    role: 'student',
  };
  const existing = await prisma.lmsUser.findUnique({ where: { email: E2E_STUDENT.email } });
  const user = existing
    ? await setPasswordEndingSessions(existing.id, hashedPassword, profile)
    : await prisma.lmsUser.create({
        data: { id: E2E_STUDENT.id, email: E2E_STUDENT.email, hashedPassword, ...profile },
      });

  await ensureStudentRole(user.id);

  // Resolve the seeded course in the DB by slug (its id should match the JSON,
  // but read it back to be safe against id drift).
  const dbCourse = await prisma.lmsCourse.findUnique({
    where: { slug: course.slug },
    select: { id: true, slug: true, title: true },
  });
  if (!dbCourse) {
    console.error(
      `Course "${course.slug}" not found in DB. Run ` +
        `\`npm run db:seed-courses -- --slug=${course.slug} --apply\` before this script.`
    );
    process.exit(1);
  }

  // Find the first lesson of the course so the enrollment points at a resumable
  // lesson (and so the spec can target a real /lessons/<lessonId> route).
  const firstLessonId = course.modules[0]?.lessons[0]?.id ?? null;

  const existingEnrollment = await prisma.lmsEnrollment.findUnique({
    where: { studentId_courseId: { studentId: user.id, courseId: dbCourse.id } },
    select: { id: true },
  });

  if (existingEnrollment) {
    await prisma.lmsEnrollment.update({
      where: { id: existingEnrollment.id },
      data: {
        status: 'active',
        lastAccessedLessonId: firstLessonId,
      },
    });
  } else {
    await prisma.lmsEnrollment.create({
      data: {
        id: E2E_ENROLLMENT_ID,
        studentId: user.id,
        courseId: dbCourse.id,
        status: 'active',
        lastAccessedLessonId: firstLessonId,
      },
    });
  }

  const firstModuleId = course.modules[0]?.id;
  if (firstModuleId) {
    await prisma.lmsQuiz.upsert({
      where: { id: E2E_QUIZ.quizId },
      create: {
        id: E2E_QUIZ.quizId,
        courseId: dbCourse.id,
        title: 'E2E knowledge check',
        passPercentage: 80,
        attemptsAllowed: 3,
      },
      update: { courseId: dbCourse.id },
    });
    await prisma.lmsQuizQuestion.upsert({
      where: { id: E2E_QUIZ.questionId },
      create: {
        id: E2E_QUIZ.questionId,
        quizId: E2E_QUIZ.quizId,
        questionText: E2E_QUIZ.questionText,
        options: E2E_QUIZ.options.map((text) => ({ text })),
        correctIndex: 0,
        orderIndex: 0,
        points: 1,
      },
      update: {},
    });
    await prisma.lmsLesson.upsert({
      where: { id: E2E_QUIZ.lessonId },
      create: {
        id: E2E_QUIZ.lessonId,
        moduleId: firstModuleId,
        title: 'E2E knowledge check',
        contentType: 'quiz',
        contentBody: E2E_QUIZ.quizId,
        orderIndex: 999,
        isPreview: false,
      },
      update: {},
    });
  }

  console.log('Seeded E2E user:', E2E_STUDENT.email);
  console.log('Enrolled in course:', dbCourse.slug, `(${dbCourse.id})`);
  console.log('First lesson id:', firstLessonId ?? '(none — lesson test will be skipped)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
