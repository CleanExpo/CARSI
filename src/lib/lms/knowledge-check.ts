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
  {
    slug: 'introduction-to-advanced-drying-equipment-and-methods',
    courseId: '0d4a43ed-2ddf-4127-87c6-0bbf028b1c91',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'ab3b6924f4649eceab812564e55f48cf19aa1c69a9d17dd0c0ca407752b3bc0e',
    quizId: '10fbeb1a-6208-47a5-b163-2e27a2854e65',
    moduleId: 'b882c7b7-32e2-4048-bb6b-3f60f9b19da3',
    lessonId: '04d07f15-ee85-4deb-9f48-79cadae80b53',
  },
  {
    slug: 'introduction-to-advanced-structural-drying-concepts',
    courseId: 'd5931601-9833-42b2-b124-e01599aee0c1',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'c6432365991f8eb6e245d41929e9c7cfe488cc71ccd95d28c26e6f2b3f85c512',
    quizId: 'c5f2818f-4571-477f-8ac0-69255b3ebc2a',
    moduleId: '01e28836-5992-4509-8726-758144c9ab19',
    lessonId: '9610fab4-fa6b-4d68-924e-8ed324c903c8',
  },
  {
    slug: 'introduction-to-applied-microbial-remediation',
    courseId: '4332007d-ce9b-4350-8720-2935f185b220',
    expectedLessonCount: 8,
    expectedLessonContentSha256: 'c5d26630ed601838b4eb99d5b52282e3c57d4ed92cf19f30418841cb4e4c2abc',
    quizId: '6c399e98-6a78-437e-b613-cf87227fc923',
    moduleId: '837dfeb8-9ad8-475d-9452-5f9e6878f257',
    lessonId: '82199902-b839-4606-91e7-0148b7ff60d7',
  },
  {
    slug: 'introduction-to-applied-structural-drying',
    courseId: 'cd1d3356-b4a5-41fa-9881-e210df4cb51b',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '59e5308ce1926bf0ecbb653c7c46396dcf0b9f5c200ef9322a80e530ccfecb48',
    quizId: 'df77f4c3-a9e4-4dcd-8393-21d6bb68d8e3',
    moduleId: 'f0bfc2da-240e-48e7-b0a8-31f95e0b04fc',
    lessonId: 'f583f5cd-1030-471b-a646-64312c9d8ea5',
  },
  {
    slug: 'introduction-to-basic-carpet-cleaning-and-drying',
    courseId: '453e4783-989f-41e7-8a41-87c01994af78',
    expectedLessonCount: 8,
    expectedLessonContentSha256: '1dcabded23dd86835420a67af112002bc2cb7e212be8c9643693cd91c069f1db',
    quizId: '349b8e48-c4ad-4a46-a09c-85f03377d5d4',
    moduleId: 'b16fc199-a270-433a-86ab-91ad2df86b65',
    lessonId: 'c8540058-54cc-4112-ac20-0e67f3719c81',
  },
  {
    slug: 'introduction-to-consulting-for-complex-water-losses',
    courseId: '14da9287-89a8-4f00-ab54-7d1f0805e5b6',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'ef04c8f12f7c6360ad2ec8f662c2ebc5641a0b97592067ce3c440ecbdc2cc6b2',
    quizId: '6268bb98-87c1-44c5-8dfd-8f815974a788',
    moduleId: '7167e179-1b57-4164-97b1-c61c03817698',
    lessonId: 'bb921e78-9c65-4611-8a3d-f71617172e7f',
  },
  {
    slug: 'introduction-to-controlled-environment-drying-methods',
    courseId: '79d34cae-5b67-4837-ae94-d8381558d2c3',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'c5420b9b42fed8aff18a0b15eba4d0e44491d40aaf2d9f00c1a07ebd4d905d6e',
    quizId: '6d2aaae8-5f72-4dd5-bb6d-31126e78b5e5',
    moduleId: '6836700c-c13d-44f8-9d39-d0e93a1ab1db',
    lessonId: '42521c03-0c25-4b5e-9cbe-97b9600940ac',
  },
  {
    slug: 'introduction-to-creating-a-clean-air-environment-best-practices-for-final-cleara',
    courseId: '5e9c2c3c-9a2b-49d9-8b83-3d7add8174fc',
    expectedLessonCount: 10,
    expectedLessonContentSha256: '69b2394207729e6d2eda9c04a998244de05c9f71b4d124b1c72c693840cbdbfa',
    quizId: '0ad7c2e3-09d5-45b1-9433-7945c1648929',
    moduleId: '28dcb2ac-c6e0-4269-af9d-3224c62792bf',
    lessonId: '5ddadd2d-7432-4448-a861-2a72536eaa85',
  },
  {
    slug: 'introduction-to-digital-moisture-mapping',
    courseId: '39377efb-bbd6-40f5-ab5c-7245c4e77bf7',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'e61ae7cfb0601736f427f8a3be1224a20d5c9f6981bd8a9f1a6e71f5ecc1438f',
    quizId: '25f96e40-0d6b-40d1-a8d0-8d7f47c5fc01',
    moduleId: '8756518c-5ae5-4d2f-86c9-c1bb5dba2b97',
    lessonId: 'cca6170b-08fa-459d-adf8-1e81557f3db5',
  },
  {
    slug: 'introduction-to-forensic-investigations-for-water-losses',
    courseId: '438f800a-735b-47ef-8aef-cbe6b2ef1356',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '730dec0b0c4091c6c2b4d69dfe0e05befc8f3cb43bf0bc5d60bad2480b591102',
    quizId: 'b6b86f88-814c-4f62-86b1-fe37b777aae3',
    moduleId: '09c2df6a-044e-4ab4-b3b8-22d4fb4f3ed1',
    lessonId: '711160c5-e265-41d5-acd8-24116022fead',
  },
  {
    slug: 'introduction-to-iaq-and-mould-understanding-airborne-spread-and-containment',
    courseId: '9ff47b03-15ab-4b0d-b341-d8939c1d866b',
    expectedLessonCount: 8,
    expectedLessonContentSha256: '73448d9e12c4bbe71c1ca6b1d0968cedd97176864282fbe95a566419c772ae0b',
    quizId: 'ddcee881-ebc7-4e74-b00f-1a0211978f1c',
    moduleId: 'b18b2e94-38d2-4564-94f4-1e339ad6a67b',
    lessonId: '7b9eec13-4e67-40a0-8bcd-534bf85d20b3',
  },
  {
    slug: 'introduction-to-improving-indoor-air-quality-after-water-damage',
    courseId: '61258279-7cc0-4f5d-8ffb-fe2b3afeb3e6',
    expectedLessonCount: 10,
    expectedLessonContentSha256: '9893da865a5001fbc7ec9c721fe531a71abbe5488c24b03ad855e3e983af42ab',
    quizId: 'f707673b-a073-4a15-b46e-a0137857abcf',
    moduleId: '1689332b-b7ea-4f88-aeef-07089d4965ad',
    lessonId: '341e79ac-005e-4d95-82f9-3817c2de6be8',
  },
  {
    slug: 'introduction-to-monitoring-air-quality-on-the-job-site',
    courseId: 'ac2ab3c5-707a-4268-ae83-e2946527ed07',
    expectedLessonCount: 8,
    expectedLessonContentSha256: '6ef2bfafbf07ac8b2668e4486bf08cb3f09f23c72facb627ed12362fcd288ebb',
    quizId: 'd3da3b01-a1f6-4f56-8231-eba1be0d8389',
    moduleId: 'ff300aee-9d15-4389-9085-c2c93f6e252b',
    lessonId: '74372e67-03f2-43e6-9fee-78f3da4b79ad',
  },
  {
    slug: 'introduction-to-odour-control-and-removal-techniques',
    courseId: '6c67e281-bb45-4205-ba55-52a911539e71',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'eca0ce0497e97f1e16ae2c03c90f1ad44e2ca2a42623d247a2a6cf9177bd9dcd',
    quizId: '61e24fdc-ef54-4939-beb1-00427602e8c7',
    moduleId: '2b0a21ad-e6ad-480b-a2cc-f6b4e436a1f5',
    lessonId: 'e586391e-3067-4a6b-a092-1ece382feee6',
  },
  {
    slug: 'introduction-to-project-management-for-water-losses',
    courseId: 'dcb37525-4e46-419d-ad7d-140f280fb2bf',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '8f0189c867f8ea3c7686d210bb0af17626afbea0c939f3860675addbae542999',
    quizId: '08814782-141f-4a91-8322-90a37fbe2112',
    moduleId: '37d2753b-8e9e-4ba0-8052-bdd167bdbb2b',
    lessonId: 'bc64c78b-0e37-4086-98c6-1970dc69e155',
  },
  {
    slug: 'introduction-to-psychrometry-science-and-calculations',
    courseId: '26ef53e1-1fe7-415e-b690-a0563d876dca',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'd0226a613c57735828f2c76fadb9bbc9d1690e544efe6e2ad324316b56ea7025',
    quizId: '83d2662a-3d7b-422b-a113-499ca180cb85',
    moduleId: '9cffc6d7-9b6d-45ab-aed3-ef25077c7162',
    lessonId: '3e10fd10-8a0d-4e44-b808-9619a7f0d24f',
  },
  {
    slug: 'introduction-to-safety-procedures-for-water-damage-work',
    courseId: '594c9233-989b-4572-8831-cc53254b5fcd',
    expectedLessonCount: 8,
    expectedLessonContentSha256: '510df81e4fcd86aa7d0ac9651f1fd44e9b868b645034307d063db47cac664a1c',
    quizId: '8f05827b-f869-4ad4-94ab-ec2a55868311',
    moduleId: '8b6b69ba-74dd-4430-bfbc-956da6b2921e',
    lessonId: 'b061469a-16db-451e-924e-4b85547d2cc9',
  },
  {
    slug: 'introduction-to-using-personal-protective-equipment',
    courseId: '5c9056ea-149d-4185-b248-05e18256bfb2',
    expectedLessonCount: 8,
    expectedLessonContentSha256: 'c6cbe906dbd06198ba562fab4035ce882124a96a0760e721404fab4127c4d8ce',
    quizId: '980ede8e-70cb-4505-a406-2659c0ba1bd1',
    moduleId: '6fe42731-56d2-45f0-abdd-3d49a4efcae5',
    lessonId: 'f85d8586-df8e-4e56-8421-672bcbafa958',
  },
  {
    slug: 'introduction-to-water-damage-estimating',
    courseId: 'ea922365-47d8-46ba-8523-7510a23f18ef',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '436da2c424c4f7f0c9690fd16f3dda9004ecfda375fce7ac23dd102cd0175063',
    quizId: 'ff83777e-8b5a-4738-baeb-8ef6c9570514',
    moduleId: '1dd2caa5-55fe-4c05-95b7-b2b2e544fde0',
    lessonId: '0c4f70da-a0fb-419e-a543-23e0b08a3108',
  },
  {
    slug: 'introduction-to-water-damage-in-commercial-buildings',
    courseId: '44e46211-5430-43fd-a8e8-8649606b9eec',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'be14c98a91bb3af8b8747ed2ee7ac4650847f24756b96140df8f90f522268eb0',
    quizId: 'afed4ff0-b8ec-4120-acc9-7c2c71a64e6f',
    moduleId: '488a9669-0e27-4ce2-8ffc-23158f69cd2f',
    lessonId: '92b64dbc-3863-4e40-9407-28f76bca88c7',
  },
  {
    slug: 'introduction-to-water-damage-marketing-and-sales',
    courseId: 'c7b31440-e157-4b75-8e59-15025a4224be',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '9dfb7aeffeabbd7bf28f75b295f57638c9ee711672756ddf2587272d35a2633a',
    quizId: '455130b1-ca12-4644-a094-063b3b8bab29',
    moduleId: 'fb03a799-53cd-4482-96f5-998c3f72e365',
    lessonId: '90b4951f-2ae2-428d-911f-6c0d61315f93',
  },
  {
    slug: 'introduction-to-water-damage-principles',
    courseId: '07753e88-f8e2-423f-b66d-098d2e94e036',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '8855dfebef119e37c7cb37c91b0b0c293b7b86a20b71afeb8123079a2944c8ce',
    quizId: 'c41b92f8-eb5b-46ee-a490-283e7f8edb4c',
    moduleId: '79b76620-f68f-43d6-953e-108aa40bb5e7',
    lessonId: '3ea907b8-16e8-492a-bc3f-57cceec7583f',
  },
  {
    slug: 'introduction-to-water-damage-restoration',
    courseId: 'ade9fe2a-47e8-4218-afe1-c2f897864cf0',
    expectedLessonCount: 9,
    expectedLessonContentSha256: 'c223c76f81f6bd5283f8abb4e65a2933646bdde555feedb15506312958b85ea8',
    quizId: '8a37395f-8688-419b-a124-aa13dcf057bd',
    moduleId: '23c9400f-5137-4351-95e1-deb4d93f2296',
    lessonId: 'e85feaf0-5068-4906-85df-0d1d7df5d94f',
  },
  {
    slug: 'introduction-to-water-extraction-methods',
    courseId: 'bc09932a-927d-4e69-ba9c-f1425509bb72',
    expectedLessonCount: 9,
    expectedLessonContentSha256: '76f18af3c533655bb04c06e8e885a785be356379f606b20262bbc81c137dad59',
    quizId: '8298b386-793a-44ea-b490-92f09392d353',
    moduleId: '050be006-6e3f-4d70-8e53-89e545cf0658',
    lessonId: '23d7a898-3073-444a-a1bc-d0d2900dea36',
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
 * Inside the caller's transaction: lock the course row, re-read, re-plan, then write the module,
 * the lesson and the quiz it opens. Throws KnowledgeCheckRefusal (and so rolls the transaction back)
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
  // The lesson first: the quiz writer refuses a quiz that no lesson of the course opens.
  await tx.lmsModule.create({ data: result.plan.module });
  await tx.lmsLesson.create({ data: result.plan.lesson });
  await seedQuizzesFile(tx, file, knowledgeCheckFileName(target.slug));
  return result.plan;
}
