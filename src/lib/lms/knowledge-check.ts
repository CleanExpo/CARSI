/**
 * Course knowledge check for a published CEC course that has none (GP-827).
 *
 * Since the GP-432 completion rule (23/11/2026), a course on the IICRC CEC approvals register
 * completes only when the learner has passed every required assessment. Courses that went live
 * with readings only cannot complete at all, and paid learners sit at 100% of lessons with no
 * quiz to take. This module adds, in ONE transaction per run, the missing pieces for a course:
 *
 *   - the quiz and its questions (written by the existing quiz seeder, `seedQuizzesFile`, so
 *     there is one owner for quiz rows), from `data/seed/<slug>-quiz.json`;
 *   - a final module "Knowledge check" holding one quiz lesson that links the quiz, in the same
 *     shape as the catalogue's own quiz lessons (contentBody = quiz id, a `quiz:<id>` resource).
 *     A learner reaches a quiz only through such a lesson.
 *
 * Every target is pinned: course id, slug, the lesson count and text we read on 11/12/2026, the quiz id
 * and fixed module/lesson ids. Anything that does not match (another course with the slug, a
 * changed lesson count, a quiz already on the course, an id already used, an unpublished course)
 * refuses the whole run and writes nothing, so a second run is refused rather than duplicated.
 *
 * The planner is pure and the writer re-reads the course under a row lock inside the
 * transaction, so a change between the dry run and `--apply` is caught. Running `--apply` is the
 * founder's approval of the quiz content (the files say `status: "draft"`); it runs only on the founder's go-ahead.
 */
import { createHash } from 'node:crypto';

import { isPublishedCourseStatus } from '@/lib/courses/course-status';

import { seedQuizzesFile, validateQuizzesFile, type QuizSeedDb, type QuizzesFile } from './quiz-seed';

export const KNOWLEDGE_CHECK_MODULE_TITLE = 'Knowledge check';
export const KNOWLEDGE_CHECK_LESSON_TITLE = 'Course knowledge check';

export type KnowledgeCheckTarget = {
  slug: string;
  courseId: string;
  /** Lessons on the live course when the quiz was written (read-only query, 11/12/2026). */
  expectedLessonCount: number;
  /**
   * sha256 of the course's lesson text when the quiz was written (lessonContentSha256 over the
   * read-only snapshot of 11/12/2026). Any edit, addition or removal of a lesson changes it, and
   * the loader then refuses: the questions may no longer match what the course teaches.
   */
  expectedLessonContentSha256: string;
  quizId: string;
  moduleId: string;
  lessonId: string;
};

/** The three CEC courses with paid learners stuck at 100% of lessons (GP-827). */
export const KNOWLEDGE_CHECK_TARGETS: readonly KnowledgeCheckTarget[] = [
  {
    slug: 'introduction-to-structural-drying-concepts',
    courseId: '903bcd2a-1995-4395-84c5-056b67dc5a43',
    expectedLessonCount: 10,
    expectedLessonContentSha256: '653107a2c3ad00b88eeed079f433fe326a15d2e94a65711e1adb0b7e364a93a6',
    quizId: '289149e1-ef7e-45f9-adcb-65f46445bda8',
    moduleId: 'b95c01e1-5c90-4aea-9793-f46ef96da060',
    lessonId: '5dc71c8f-b4aa-4606-97be-e4a5f042b4bc',
  },
  {
    slug: 'introduction-to-air-quality-fundamentals',
    courseId: '3c166311-a7e6-4830-9e2b-98ba5db818d6',
    expectedLessonCount: 10,
    expectedLessonContentSha256: '3b26c4cd5f2ce977f45c4df1d542a3b0a12cfc3b19c4c210551bfeec87bf7035',
    quizId: '970911d3-e884-45ca-9117-51fbbe5dc18f',
    moduleId: '10a2eb01-1b62-4388-9d89-facfe59ba47d',
    lessonId: '6ca00c95-45e8-4d5d-a70b-899c41c5e59d',
  },
  {
    slug: 'introduction-to-smoke-and-soot-damage-restoration',
    courseId: 'cc0d7305-8500-4396-93ff-81d27125a9df',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'dc0132bf5b8bda9083f077cec842495bd5cd1f5cb486ab199ae0aa5d5dd7cbc3',
    quizId: '71966b3f-5ae1-4cb5-bb4c-f1ea0824b186',
    moduleId: 'e733705a-3b4e-48fa-8b5f-47f88125e065',
    lessonId: '7d1d5582-925e-4c66-88a5-30e4c19880cf',
  },
];

export function knowledgeCheckFileName(slug: string): string {
  return `${slug}-quiz.json`;
}

/** One fingerprint of a course's lesson text: sha256 of [[lessonId, contentBody]] sorted by id. */
export function lessonContentSha256(lessons: readonly { id: string; contentBody: string | null }[]): string {
  const rows = lessons.map((l) => [l.id, l.contentBody ?? ''] as const);
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

/** What the planner needs to know about the live course, read in one place. */
export type CourseSnapshot = {
  course: { id: string; slug: string; status: string | null; isPublished: boolean | null } | null;
  moduleOrderIndexes: number[];
  moduleTitles: string[];
  lessons: { id: string; contentBody: string | null }[];
  courseQuizCount: number;
  quizIdTaken: boolean;
  moduleIdTaken: boolean;
  lessonIdTaken: boolean;
};

export type KnowledgeCheckPlan = {
  target: KnowledgeCheckTarget;
  file: QuizzesFile;
  module: { id: string; courseId: string; title: string; orderIndex: number };
  lesson: {
    id: string;
    moduleId: string;
    title: string;
    contentType: 'quiz';
    contentBody: string;
    orderIndex: number;
    isPreview: false;
    resources: { label: string; url: string }[];
    durationMinutes: null;
  };
  questionCount: number;
};

export type PlanResult = { ok: true; plan: KnowledgeCheckPlan } | { ok: false; reasons: string[] };

/** Pure: decides from the file and the snapshot alone. Every reason is collected, not just the first. */
export function planKnowledgeCheck(
  target: KnowledgeCheckTarget,
  file: QuizzesFile,
  snap: CourseSnapshot
): PlanResult {
  const reasons: string[] = [];
  try {
    validateQuizzesFile(file, knowledgeCheckFileName(target.slug));
  } catch (e) {
    // A malformed file is refused here, before anything reads its entries.
    return { ok: false, reasons: [e instanceof Error ? e.message : String(e)] };
  }
  if (file.courseSlug !== target.slug) reasons.push(`quiz file is for "${file.courseSlug}", not "${target.slug}"`);
  if (file.quizzes.length !== 1) reasons.push(`quiz file must hold exactly one quiz (has ${file.quizzes.length})`);
  else if (file.quizzes[0]!.quizId !== target.quizId) {
    reasons.push(`quiz file quizId ${file.quizzes[0]!.quizId} is not the pinned ${target.quizId}`);
  }

  const c = snap.course;
  if (!c) {
    reasons.push(`no course with slug "${target.slug}"`);
  } else {
    if (c.id !== target.courseId) reasons.push(`course "${target.slug}" has id ${c.id}, not the pinned ${target.courseId}`);
    if (!isPublishedCourseStatus(c.status) || c.isPublished !== true) {
      reasons.push(`course "${target.slug}" is not published (status ${c.status ?? 'null'})`);
    }
  }
  if (snap.lessons.length !== target.expectedLessonCount) {
    reasons.push(`course has ${snap.lessons.length} lessons, expected ${target.expectedLessonCount}: content changed since the quiz was written`);
  } else if (lessonContentSha256(snap.lessons) !== target.expectedLessonContentSha256) {
    reasons.push('lesson text differs from the text the quiz was written from: content changed since the quiz was written');
  }
  if (snap.courseQuizCount > 0) reasons.push(`course already has ${snap.courseQuizCount} quiz(zes); refusing to add another`);
  if (snap.quizIdTaken) reasons.push(`quiz id ${target.quizId} already exists`);
  if (snap.moduleIdTaken) reasons.push(`module id ${target.moduleId} already exists`);
  if (snap.lessonIdTaken) reasons.push(`lesson id ${target.lessonId} already exists`);
  if (snap.moduleTitles.some((t) => t.trim().toLowerCase() === KNOWLEDGE_CHECK_MODULE_TITLE.toLowerCase())) {
    reasons.push(`course already has a "${KNOWLEDGE_CHECK_MODULE_TITLE}" module`);
  }
  if (reasons.length > 0) return { ok: false, reasons };

  const orderIndex = snap.moduleOrderIndexes.length ? Math.max(...snap.moduleOrderIndexes) + 1 : 0;
  return {
    ok: true,
    plan: {
      target,
      file,
      module: { id: target.moduleId, courseId: target.courseId, title: KNOWLEDGE_CHECK_MODULE_TITLE, orderIndex },
      lesson: {
        id: target.lessonId,
        moduleId: target.moduleId,
        title: KNOWLEDGE_CHECK_LESSON_TITLE,
        contentType: 'quiz',
        contentBody: target.quizId,
        orderIndex: 0,
        isPreview: false,
        resources: [{ label: KNOWLEDGE_CHECK_LESSON_TITLE, url: `quiz:${target.quizId}` }],
        // Fail-closed by schema design: no measured length, so none is shown.
        durationMinutes: null,
      },
      questionCount: file.quizzes[0]!.questions.length,
    },
  };
}

export function describePlan(plan: KnowledgeCheckPlan): string[] {
  const q = plan.file.quizzes[0]!;
  return [
    `${plan.target.slug} (${plan.target.courseId})`,
    `  quiz ${q.quizId} "${q.title}": ${plan.questionCount} questions, pass ${q.passPercentage}%, ${q.attemptsAllowed} attempts`,
    `  module ${plan.module.id} "${plan.module.title}" at position ${plan.module.orderIndex}`,
    `  lesson ${plan.lesson.id} "${plan.lesson.title}" -> quiz:${q.quizId}`,
  ];
}

/** The reads the planner needs; the Prisma client and a transaction client both satisfy it. */
export type KnowledgeCheckReadDb = {
  lmsCourse: {
    findUnique(args: {
      where: { slug: string };
      select: { id: true; slug: true; status: true; isPublished: true };
    }): Promise<{ id: string; slug: string; status: string | null; isPublished: boolean | null } | null>;
  };
  lmsModule: {
    findMany(args: {
      where: { courseId: string };
      select: { orderIndex: true; title: true };
    }): Promise<{ orderIndex: number; title: string }[]>;
    count(args: { where: { id: string } }): Promise<number>;
  };
  lmsLesson: {
    count(args: { where: { id: string } }): Promise<number>;
    findMany(args: {
      where: { module: { courseId: string } };
      select: { id: true; contentBody: true };
    }): Promise<{ id: string; contentBody: string | null }[]>;
  };
  lmsQuiz: {
    count(args: { where: { courseId: string } | { id: string } }): Promise<number>;
  };
};

export async function readCourseSnapshot(db: KnowledgeCheckReadDb, target: KnowledgeCheckTarget): Promise<CourseSnapshot> {
  const course = await db.lmsCourse.findUnique({
    where: { slug: target.slug },
    select: { id: true, slug: true, status: true, isPublished: true },
  });
  const courseId = course?.id ?? target.courseId;
  const modules = await db.lmsModule.findMany({ where: { courseId }, select: { orderIndex: true, title: true } });
  return {
    course,
    moduleOrderIndexes: modules.map((m) => m.orderIndex),
    moduleTitles: modules.map((m) => m.title),
    lessons: await db.lmsLesson.findMany({ where: { module: { courseId } }, select: { id: true, contentBody: true } }),
    courseQuizCount: await db.lmsQuiz.count({ where: { courseId } }),
    quizIdTaken: (await db.lmsQuiz.count({ where: { id: target.quizId } })) > 0,
    moduleIdTaken: (await db.lmsModule.count({ where: { id: target.moduleId } })) > 0,
    lessonIdTaken: (await db.lmsLesson.count({ where: { id: target.lessonId } })) > 0,
  };
}

export class KnowledgeCheckRefusal extends Error {
  constructor(
    readonly slug: string,
    readonly reasons: string[]
  ) {
    super(`${slug}: ${reasons.join('; ')}`);
    this.name = 'KnowledgeCheckRefusal';
  }
}

export type KnowledgeCheckWriteDb = KnowledgeCheckReadDb &
  QuizSeedDb & {
    $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
    lmsModule: KnowledgeCheckReadDb['lmsModule'] & {
      create(args: { data: KnowledgeCheckPlan['module'] }): Promise<unknown>;
    };
    lmsLesson: KnowledgeCheckReadDb['lmsLesson'] & {
      create(args: { data: KnowledgeCheckPlan['lesson'] }): Promise<unknown>;
    };
  };

/**
 * Inside the caller's transaction: lock the course row, re-read, re-plan, then write the quiz,
 * the module and the lesson. Throws KnowledgeCheckRefusal (and so rolls the transaction back)
 * when the course no longer matches.
 */
export async function applyKnowledgeCheck(
  tx: KnowledgeCheckWriteDb,
  target: KnowledgeCheckTarget,
  file: QuizzesFile
): Promise<KnowledgeCheckPlan> {
  // Lock order: course, then its modules, then its lessons. The course lock blocks a new module
  // (its foreign key takes a key-share lock on the course row); the module locks block a new
  // lesson the same way; the lesson locks block an edit to lesson text. So the content read
  // below cannot change before this transaction commits.
  await tx.$queryRaw`SELECT id FROM lms_courses WHERE id = ${target.courseId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM lms_modules WHERE course_id = ${target.courseId}::uuid ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT l.id FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id WHERE m.course_id = ${target.courseId}::uuid ORDER BY l.id FOR UPDATE OF l`;
  const result = planKnowledgeCheck(target, file, await readCourseSnapshot(tx, target));
  if (!result.ok) throw new KnowledgeCheckRefusal(target.slug, result.reasons);
  await seedQuizzesFile(tx, file, knowledgeCheckFileName(target.slug));
  await tx.lmsModule.create({ data: result.plan.module });
  await tx.lmsLesson.create({ data: result.plan.lesson });
  return result.plan;
}
