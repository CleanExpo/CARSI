/** GP-809 isolated acceptance. Never run against a live course or an unguarded DB.
 * Authoring is not execution evidence. Uses native completion and quiz-writing code.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { expect, it, vi } from 'vitest';
import { gradeRubric } from '@/lib/practical-assessment-grading';
import { gstFromGstInclusiveCents } from '@/lib/billing/tax-invoice';

// Transport boundaries only; native persistence, grading and completion are real.
vi.mock('@/lib/server/iicrc-cec-submission', () => ({ processIicrcCecSubmissionForEnrollment: vi.fn(async () => {}) }));
vi.mock('@/lib/server/learner-lifecycle-nudges', () => ({ notifyEnrollmentCourseComplete: vi.fn(async () => {}) }));
import { pgSuiteTarget } from '@/test-utils/pg-disposable';
import { writeQuizQuestions } from '@/lib/lms/quiz-explanation-carry';
import { computeQuizResult } from '@/lib/server/lms-completion';

const root = 'data/courses/wireless-environmental-monitoring-sensor-to-service';
const slug = 'wireless-environmental-monitoring-sensor-to-service';
const course = JSON.parse(readFileSync(`${root}/v1-draft/courses-catalog.json`, 'utf8')).courses[0];
const quiz = JSON.parse(readFileSync(`${root}/v1-draft/${slug}-quiz.json`, 'utf8')).quizzes[0];
const practical = JSON.parse(readFileSync(`${root}/v1-draft/${slug}-assessment.json`, 'utf8')).assessment;
const sql = readFileSync(`${root}/acceptance/registration-readback.sql`, 'utf8');

it('requires exact registration and both native assessment passes before completion', async () => {
  const target = pgSuiteTarget(process.env);
  // Unlike an optional local suite, this acceptance cannot pass by skipping.
  if (!target.runnable) throw new Error(target.refusal ?? 'GP809 requires disposable PostgreSQL; NOT RUN');
  const { prisma } = await import('@/lib/prisma');
  const { reviewSubmission } = await import('@/lib/server/practical-assessment');
  const { syncEnrollmentCompletion } = await import('@/lib/server/enrollment-service');
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  const learner = randomUUID();
  const instructor = course.instructorId;
  const enrollment = randomUUID();
  let created = false;
  await db.connect();
  async function readback() {
    try { await db.query(sql); } finally { await db.query('ROLLBACK'); }
  }
  async function sync() {
    await syncEnrollmentCompletion(enrollment, learner, course.id, { skipIicrcAutoSubmit: true });
    return (await prisma.lmsEnrollment.findUniqueOrThrow({ where: { id: enrollment } })).status;
  }
  try {
    // Exact source IDs are intentional. Never upsert or delete a pre-existing record.
    expect(await prisma.lmsCourse.count({ where: { OR: [{ id: course.id }, { slug }] } })).toBe(0);
    expect(await prisma.lmsQuiz.count({ where: { id: quiz.quizId } })).toBe(0);
    expect(await prisma.lmsPracticalAssessment.count({ where: { id: practical.id } })).toBe(0);
    expect(await prisma.lmsUser.count({ where: { id: instructor } })).toBe(0);
    expect(instructor).toBe('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
    expect(course.isFree).toBe(false);
    expect(course.modules).toHaveLength(8);
    expect(quiz.questions).toHaveLength(24);
    expect(computeQuizResult(19, 24, 80).passed).toBe(false);
    expect(computeQuizResult(20, 24, 80).passed).toBe(true);
    await prisma.$transaction(async tx => {
      await tx.lmsUser.createMany({ data: [learner, instructor].map(id => ({ id, email: `${id}@gp809-test.invalid`, hashedPassword: 'test-only' })) });
      await tx.lmsCourse.create({ data: { id: course.id, slug, title: course.title, instructorId: instructor, status: 'draft', priceAud: course.priceAud, isFree: course.isFree, cecHours: 0, isPublished: false } });
      for (const courseModule of course.modules) {
        await tx.lmsModule.create({ data: { id: courseModule.id, courseId: course.id, title: courseModule.title, orderIndex: courseModule.orderIndex } });
        for (const lesson of courseModule.lessons) {
          await tx.lmsLesson.create({ data: { ...lesson, moduleId: courseModule.id } });
          await tx.lmsLessonProgress.create({ data: { studentId: learner, lessonId: lesson.id, completed: true, completedAt: new Date() } });
        }
      }
      await tx.lmsEnrollment.create({ data: { id: enrollment, studentId: learner, courseId: course.id, status: 'active' } });
      await tx.lmsQuiz.create({ data: { id: quiz.quizId, courseId: course.id, title: quiz.title, passPercentage: quiz.passPercentage, attemptsAllowed: quiz.attemptsAllowed } });
      await writeQuizQuestions(tx, quiz.quizId, quiz.questions);
      await tx.lmsPracticalAssessment.create({ data: { id: practical.id, courseId: course.id, title: practical.title, instructions: practical.instructions, passThreshold: practical.passThreshold, isPublished: true } });
      for (const [orderIndex, criterion] of practical.criteria.entries()) {
        await tx.lmsRubricCriterion.create({ data: { ...criterion, assessmentId: practical.id, orderIndex } });
      }
    });
    created = true;
    await readback();
    const storedCourse = await prisma.lmsCourse.findUniqueOrThrow({ where: { id: course.id } });
    expect(storedCourse.title).toBe(course.title);
    expect(storedCourse.instructorId).toBe(course.instructorId);
    expect(storedCourse.isFree).toBe(false);
    const cents = storedCourse.priceAud.mul(100).toNumber();
    expect(Number.isSafeInteger(cents)).toBe(true);
    expect(cents).toBe(5500);
    expect(gstFromGstInclusiveCents(cents)).toBe(500);
    await prisma.lmsCourse.update({ where: { id: course.id }, data: { priceAud: '54.99' } });
    await expect(readback()).rejects.toThrow('catalogue instructor/title/price/free parity');
    await prisma.lmsCourse.update({ where: { id: course.id }, data: { priceAud: course.priceAud, instructorId: learner } });
    await expect(readback()).rejects.toThrow('catalogue instructor/title/price/free parity');
    await prisma.lmsCourse.update({ where: { id: course.id }, data: { instructorId: instructor } });
    await readback();
    const criteria = await prisma.lmsRubricCriterion.findMany({ where: { assessmentId: practical.id }, orderBy: { orderIndex: 'asc' } });
    const fullScores = criteria.map(c => ({ criterionId: c.id, points: c.maxPoints }));
    const extraQuiz = randomUUID();
    await prisma.lmsQuiz.create({ data: { id: extraQuiz, courseId: course.id, title: 'Forbidden extra graded check' } });
    await expect(readback()).rejects.toThrow('exact final quiz ID');
    await prisma.lmsQuiz.delete({ where: { id: extraQuiz } });
    await prisma.lmsPracticalAssessment.update({ where: { id: practical.id }, data: { isPublished: false } });
    await expect(readback()).rejects.toThrow('exact published practical ID');
    await prisma.lmsPracticalAssessment.update({ where: { id: practical.id }, data: { isPublished: true } });
    await prisma.lmsRubricCriterion.updateMany({ where: { assessmentId: practical.id, orderIndex: 1 }, data: { critical: false } });
    await expect(readback()).rejects.toThrow('must remain critical');
    await prisma.lmsRubricCriterion.updateMany({ where: { assessmentId: practical.id, orderIndex: 1 }, data: { critical: true } });
    await readback();
    expect(await sync()).toBe('active'); // lessons alone
    await prisma.lmsQuizAttempt.create({ data: { quizId: quiz.quizId, studentId: learner, ...computeQuizResult(19, 24, 80), answers: {} } });
    expect(await sync()).toBe('active'); // failed quiz
    const earlyPractical = await prisma.lmsAssessmentSubmission.create({ data: { assessmentId: practical.id, studentId: learner, evidenceText: 'Isolated fixture only', status: 'pending' } });
    await reviewSubmission({ submissionId: earlyPractical.id, reviewerId: instructor, scores: fullScores });
    expect(await sync()).toBe('active'); // practical pass cannot bypass failed quiz
    await prisma.lmsAssessmentSubmission.delete({ where: { id: earlyPractical.id } });
    await prisma.lmsQuizAttempt.create({ data: { quizId: quiz.quizId, studentId: learner, ...computeQuizResult(20, 24, 80), answers: {} } });
    expect(await sync()).toBe('active'); // passed quiz, no practical submission
    const critical = criteria.filter(c => c.critical);
    expect(critical.map(c => c.orderIndex)).toEqual([1, 3, 4]);
    for (const failedCriterion of critical) {
      const submission = await prisma.lmsAssessmentSubmission.create({ data: { assessmentId: practical.id, studentId: learner, evidenceText: 'Isolated critical-failure fixture', status: 'pending' } });
      expect(await sync()).toBe('active');
      const scores = fullScores.map(s => ({ ...s, points: s.criterionId === failedCriterion.id ? 0 : s.points }));
      const grade = gradeRubric({ criteria, scores: Object.fromEntries(scores.map(s => [s.criterionId, s.points])), passThreshold: practical.passThreshold });
      expect(grade).toMatchObject({ total: 80, maxScore: 100, pct: 80, passed: false, failedCriticalCriteria: [failedCriterion.label] });
      const result = await reviewSubmission({ submissionId: submission.id, reviewerId: instructor, scores });
      expect(result).toMatchObject({ status: 'failed', totalScore: 80, passed: false });
      const stored = await prisma.lmsAssessmentSubmission.findUniqueOrThrow({ where: { id: submission.id } });
      expect(stored).toMatchObject({ status: 'failed', totalScore: 80, reviewerId: instructor });
      expect(stored.criterionScores).toEqual(scores);
      expect(stored.reviewedAt).not.toBeNull();
      expect(await sync()).toBe('active');
    }
    const firstLesson = course.modules[0].lessons[0].id;
    await prisma.lmsLessonProgress.updateMany({ where: { studentId: learner, lessonId: firstLesson }, data: { completed: false, completedAt: null } });
    const finalSubmission = await prisma.lmsAssessmentSubmission.create({ data: { assessmentId: practical.id, studentId: learner, evidenceText: 'Isolated full-mark fixture', status: 'pending' } });
    const fullResult = await reviewSubmission({ submissionId: finalSubmission.id, reviewerId: instructor, scores: fullScores });
    expect(fullResult).toMatchObject({ status: 'passed', totalScore: 100, passed: true });
    const storedPass = await prisma.lmsAssessmentSubmission.findUniqueOrThrow({ where: { id: finalSubmission.id } });
    expect(storedPass).toMatchObject({ status: 'passed', totalScore: 100, reviewerId: instructor });
    expect(storedPass.criterionScores).toEqual(fullScores);
    expect(storedPass.reviewedAt).not.toBeNull();
    expect(await sync()).toBe('active'); // both passes cannot bypass unfinished lesson
    await prisma.lmsLessonProgress.updateMany({ where: { studentId: learner, lessonId: firstLesson }, data: { completed: true, completedAt: new Date() } });
    const completingSubmission = await prisma.lmsAssessmentSubmission.create({ data: { assessmentId: practical.id, studentId: learner, evidenceText: 'Isolated eligible review fixture', status: 'pending' } });
    await reviewSubmission({ submissionId: completingSubmission.id, reviewerId: instructor, scores: fullScores });
    expect((await prisma.lmsEnrollment.findUniqueOrThrow({ where: { id: enrollment } })).status).toBe('completed');
    expect(await sync()).toBe('completed');
    // Missing registrations must fail acceptance, regardless of legacy zero-CEC policy.
    await prisma.lmsQuiz.delete({ where: { id: quiz.quizId } });
    await expect(readback()).rejects.toThrow('exact final quiz ID');
  } finally {
    if (created) {
      await prisma.lmsCourse.delete({ where: { id: course.id } });
      await prisma.lmsUser.deleteMany({ where: { id: { in: [learner, instructor] } } });
    }
    await db.end();
    await prisma.$disconnect();
  }
});
