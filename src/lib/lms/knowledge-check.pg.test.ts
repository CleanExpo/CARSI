/**
 * GP-827 on a REAL PostgreSQL: the knowledge-check loader's write path and what it does for a
 * learner who is stuck at 100% of lessons on a CEC course, through the real service code.
 *
 * Uses the real Structural Drying target (its pinned course id, its CEC-registry slug and its
 * quiz file), so the CEC assessment gate is the real one. Proves:
 *   - before the load, a learner with every reading done stays active (no assessment exists);
 *   - one load writes the quiz with every question, a final "Knowledge check" module and a quiz
 *     lesson linking the quiz; a second load is refused and writes nothing more;
 *   - the quiz lesson cannot be marked done without a pass; a failed attempt leaves the
 *     enrolment active; a pass alone still leaves it active (the quiz lesson is not done);
 *     marking the quiz lesson done after the pass (the Continue button) completes the course.
 *
 * Where it runs: CI's E2E job (`npm run test:pg`) against its migrated postgres:16 service.
 * It needs a disposable loopback database (src/test-utils/pg-disposable.ts); locally it skips.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

import type { QuizzesFile } from './quiz-seed';

const DB_URL = process.env.DATABASE_URL?.trim() ?? '';
const TARGET = pgSuiteTarget(process.env);
const RUNNABLE = TARGET.runnable;

// The completion sync after an assessment pass fires the IICRC auto-submit; nothing is sent here.
const iicrcAutoSubmit = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@/lib/server/iicrc-cec-submission', async (original) => ({
  ...(await original<typeof import('@/lib/server/iicrc-cec-submission')>()),
  processIicrcCecSubmissionForEnrollment: iicrcAutoSubmit,
}));

if (!RUNNABLE) {
  describe('GP-827 knowledge check (real PostgreSQL)', () => {
    const refusal = TARGET.refusal;
    if (refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(refusal);
      });
    } else {
      it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
    }
  });
}

describe.runIf(RUNNABLE)('GP-827 knowledge check (real PostgreSQL)', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let service: typeof import('@/lib/server/enrollment-service');
  let kc: typeof import('./knowledge-check');
  let gate: typeof import('@/lib/admin/course-publish-gate');
  let curriculum: typeof import('@/lib/server/course-catalog-sync').courseWithCurriculum;
  const db = new pg.Client({ connectionString: DB_URL });
  let ids: { learner: string; instructor: string; enrolment: string; lessons: string[] };
  let real: import('./knowledge-check').KnowledgeCheckTarget;
  let target: import('./knowledge-check').KnowledgeCheckTarget;
  let file: QuizzesFile;

  beforeAll(async () => {
    await db.connect();
    ({ prisma } = await import('@/lib/prisma'));
    service = await import('@/lib/server/enrollment-service');
    kc = await import('./knowledge-check');
    gate = await import('@/lib/admin/course-publish-gate');
    ({ courseWithCurriculum: curriculum } = await import('@/lib/server/course-catalog-sync'));
    real = kc.KNOWLEDGE_CHECK_TARGETS.find((t) => t.slug === 'introduction-to-structural-drying-concepts')!;
    file = JSON.parse(
      readFileSync(join(process.cwd(), 'data', 'seed', kc.knowledgeCheckFileName(real.slug)), 'utf8')
    ) as QuizzesFile;
  });

  afterAll(async () => {
    await prisma?.$disconnect().catch(() => {});
    await db.end().catch(() => {});
  });

  beforeEach(async () => {
    ids = {
      learner: randomUUID(),
      instructor: randomUUID(),
      enrolment: randomUUID(),
      lessons: Array.from({ length: real.expectedLessonCount }, () => randomUUID()),
    };
    // The real target, with its text fingerprint swapped for this synthetic course's text.
    target = {
      ...real,
      expectedLessonContentSha256: kc.lessonContentSha256(ids.lessons.map((id) => ({ id, contentBody: 'Body' }))),
    };
    await db.query(
      "INSERT INTO lms_users (id, email, hashed_password, role) VALUES ($1, $2, 'x', NULL), ($3, $4, 'x', NULL)",
      [ids.learner, `learner-${ids.learner}@pg-test.invalid`, ids.instructor, `inst-${ids.instructor}@pg-test.invalid`]
    );
    await db.query(
      "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud, is_published) VALUES ($1, $2, 'GP-827 test', $3, 'published', 29, true)",
      [target.courseId, target.slug, ids.instructor]
    );
    for (const [i, lessonId] of ids.lessons.entries()) {
      const moduleId = randomUUID();
      await db.query('INSERT INTO lms_modules (id, course_id, title, order_index) VALUES ($1, $2, $3, $4)', [
        moduleId,
        target.courseId,
        `Module ${i + 1}`,
        i,
      ]);
      await db.query(
        "INSERT INTO lms_lessons (id, module_id, title, content_type, content_body, order_index) VALUES ($1, $2, $3, 'text', 'Body', 0)",
        [lessonId, moduleId, `Reading ${i + 1}`]
      );
      await db.query(
        'INSERT INTO lms_lesson_progress (id, student_id, lesson_id, completed, completed_at) VALUES ($1, $2, $3, true, now())',
        [randomUUID(), ids.learner, lessonId]
      );
    }
    await db.query("INSERT INTO lms_enrollments (id, student_id, course_id, status) VALUES ($1, $2, $3, 'active')", [
      ids.enrolment,
      ids.learner,
      target.courseId,
    ]);
  });

  afterEach(async () => {
    await db.query('DELETE FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1', [ids.enrolment]).catch(() => {});
    await db.query('DELETE FROM lms_courses WHERE id = $1', [target.courseId]);
    await db.query('DELETE FROM lms_users WHERE id = ANY($1::uuid[])', [[ids.learner, ids.instructor]]);
  });

  const status = async () =>
    (await db.query<{ status: string }>('SELECT status FROM lms_enrollments WHERE id = $1', [ids.enrolment])).rows[0]!.status;
  const count = async (sql: string) => Number((await db.query<{ n: string }>(sql, [target.courseId])).rows[0]!.n);
  const load = () =>
    prisma.$transaction((tx) =>
      kc.applyKnowledgeCheck(tx as unknown as import('./knowledge-check').KnowledgeCheckWriteDb, target, file)
    );
  const attempt = (passed: boolean) =>
    db.query(
      "INSERT INTO lms_quiz_attempts (id, quiz_id, student_id, score_percent, passed, answers) VALUES ($1, $2, $3, $4, $5, '{}'::jsonb)",
      [randomUUID(), target.quizId, ids.learner, passed ? 100 : 25, passed]
    );
  // The publish gate's rule, on the course as stored (what scripts/check-cec-courses-completable.ts reads).
  const notCompletable = async () =>
    gate.assessmentBlockers(
      (await prisma.lmsCourse.findUnique({ where: { id: target.courseId }, include: curriculum }))!
    ).length;
  const markQuizLesson = () =>
    service.patchLessonProgress({
      studentId: ids.learner,
      lessonId: target.lessonId,
      enrollmentId: ids.enrolment,
      courseId: target.courseId,
      completed: true,
    });

  it('a stuck learner stays active, then completes only after passing the loaded quiz and its lesson', async () => {
    await service.syncEnrollmentCompletion(ids.enrolment, ids.learner, target.courseId);
    expect(await status()).toBe('active');
    expect(await notCompletable()).toBe(1);

    const plan = await load();
    expect(await notCompletable()).toBe(0);
    expect(plan.module.orderIndex).toBe(target.expectedLessonCount);
    expect(await count('SELECT count(*) AS n FROM lms_quizzes WHERE course_id = $1')).toBe(1);
    expect(
      await count(
        'SELECT count(*) AS n FROM lms_quiz_questions q JOIN lms_quizzes z ON z.id = q.quiz_id WHERE z.course_id = $1'
      )
    ).toBe(file.quizzes[0]!.questions.length);
    const lesson = (
      await db.query<{ content_type: string; content_body: string; resources: unknown; title: string }>(
        'SELECT l.content_type, l.content_body, l.resources, m.title FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id WHERE l.id = $1',
        [target.lessonId]
      )
    ).rows[0]!;
    expect(lesson).toMatchObject({ content_type: 'quiz', content_body: target.quizId, title: 'Knowledge check' });
    expect(lesson.resources).toEqual([{ label: 'Course knowledge check', url: `quiz:${target.quizId}` }]);

    await expect(load()).rejects.toBeInstanceOf(kc.KnowledgeCheckRefusal);
    expect(await count('SELECT count(*) AS n FROM lms_quizzes WHERE course_id = $1')).toBe(1);
    expect(await count('SELECT count(*) AS n FROM lms_modules WHERE course_id = $1')).toBe(target.expectedLessonCount + 1);

    await expect(markQuizLesson()).rejects.toMatchObject({ code: 'QUIZ_NOT_PASSED' });
    await attempt(false);
    await service.syncCompletionAfterAssessmentPassed(ids.learner, target.courseId);
    expect(await status()).toBe('active');

    await attempt(true);
    await service.syncCompletionAfterAssessmentPassed(ids.learner, target.courseId);
    expect(await status()).toBe('active');

    await markQuizLesson();
    expect(await status()).toBe('completed');
  });

  it('refuses and writes nothing when a lesson text was edited with the count unchanged', async () => {
    await db.query("UPDATE lms_lessons SET content_body = 'Rewritten' WHERE id = $1", [ids.lessons[2]]);
    await expect(load()).rejects.toThrow(/lesson text differs/);
    expect(await count('SELECT count(*) AS n FROM lms_quizzes WHERE course_id = $1')).toBe(0);
    expect(await count('SELECT count(*) AS n FROM lms_modules WHERE course_id = $1')).toBe(target.expectedLessonCount);
  });

  it('the real pinned fingerprint refuses this synthetic course (the pin is enforced)', async () => {
    await expect(
      prisma.$transaction((tx) =>
        kc.applyKnowledgeCheck(tx as unknown as import('./knowledge-check').KnowledgeCheckWriteDb, real, file)
      )
    ).rejects.toThrow(/lesson text differs/);
    expect(await count('SELECT count(*) AS n FROM lms_quizzes WHERE course_id = $1')).toBe(0);
  });

  it('refuses and writes nothing when the course lesson count has drifted', async () => {
    await db.query('DELETE FROM lms_lessons WHERE id = $1', [ids.lessons[0]]);
    await expect(load()).rejects.toThrow(/content changed/);
    expect(await count('SELECT count(*) AS n FROM lms_quizzes WHERE course_id = $1')).toBe(0);
    expect(await count('SELECT count(*) AS n FROM lms_modules WHERE course_id = $1')).toBe(target.expectedLessonCount);
  });
});
