import { createHash, randomUUID } from 'node:crypto';

import { Prisma } from '@/generated/prisma/client';

import { prisma } from '@/lib/prisma';
import {
  CURRICULUM_FORMAT, CURRICULUM_MARKER, hasCurriculumPersistence, hasStructuredModules,
  readAdminCourseCurriculum, validateStructuredCourse, type CurriculumPersistence,
} from '@/lib/admin/admin-course-curriculum-readback';
import type { CurriculumModule } from '@/lib/server/ai-course-curriculum';
import { isCecExcludedSlug } from '@/lib/seed/cec-professional-assignments';
import { getCecApproval } from '@/lib/seed/cec-approvals';
import { resolveLmsCourseCecHours } from '@/lib/server/course-cec-hours';
import { isCreditHeld } from '@/lib/seed/credit-hold';
import { formatLmsCourseDurationHoursLabel } from '@/lib/server/course-duration-hours';
import {
  courseWithCurriculum,
  DEFAULT_INSTRUCTOR_ID,
  ensureCatalogInstructor,
  type CourseWithCurriculum,
} from '@/lib/server/course-catalog-sync';
import { writeOwnedQuiz, writeQuizQuestions } from '@/lib/lms/quiz-explanation-carry';
import {
  CoursePublishBlockedError,
  courseContentSha256,
  evaluatePublishGate,
} from '@/lib/admin/course-publish-gate';

/** Interactive tx default is 5s; remote Postgres + many modules/lessons exceeds that (P2028). */
const ADMIN_COURSE_WRITE_TX_OPTIONS = {
  maxWait: 15_000,
  timeout: 120_000,
} as const;

export type AdminQuizQuestionInput = {
  questionText: string;
  options: string[];
  correctIndex: number;
  points?: number;
  /** Practitioner-authored "why" for a wrong answer. Absent: the saved one is kept. */
  explanation?: string | null;
};

export type AdminModuleQuizInput = {
  id?: string;
  title?: string;
  passPercentage?: number;
  attemptsAllowed?: number;
  questions: AdminQuizQuestionInput[];
};

export type AdminModuleInput = {
  id?: string;
  title: string;
  textContent?: string;
  videoUrl?: string;
  /**
   * Optional module knowledge-check quiz. When present, a `quiz` lesson is created in the
   * module and wired to an `LmsQuiz` (+ questions) so it renders in the player AND counts
   * toward the course completion gate (`allCourseQuizzesPassed`). Omit for no quiz.
   */
  quiz?: AdminModuleQuizInput;
  description?: string | null;
  lessons?: CurriculumModule['lessons'];
};

export type AdminCourseWriteInput = {
  title: string;
  description?: string | null;
  thumbnailUrl?: string;
  introVideoUrl?: string;
  introThumbnailUrl?: string;
  slug?: string;
  isFree: boolean;
  priceAud: number;
  published: boolean;
  cecHours?: number | null;
  durationHours?: number | null;
  iicrcDiscipline?: string | null;
  level?: string | null;
  category?: string | null;
  modules: AdminModuleInput[];
  /** `contentDigest` of the course the editor loaded. An update must send it. */
  contentDigest?: string;
};

/**
 * Fingerprint of everything the course editor can overwrite: the learner-visible content plus
 * price, free flag and CEC hours. Publication state is left out, because the editor's own review
 * buttons change it while the form stays open.
 */
export function courseEditorDigest(course: CourseWithCurriculum): string {
  const parts = [
    courseContentSha256(course),
    Number(course.priceAud).toFixed(2),
    course.isFree,
    course.cecHours != null ? Number(course.cecHours) : null,
  ];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function parseOptionalHours(raw: unknown): number | null | undefined {
  if (raw === null) return null;
  if (raw === undefined || raw === '') return undefined;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw));
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
}

function parseOptionalTrimmedString(raw: unknown): string | null | undefined {
  if (raw === null) return null;
  if (typeof raw !== 'string') return undefined;
  const t = raw.trim();
  return t ? t : null;
}

/**
 * Parse a module quiz from request input. Returns a validated quiz (only well-formed
 * questions kept — text present, ≥2 options, correctIndex in range), or undefined if there
 * is no quiz or nothing valid. Lenient by design so a malformed quiz never rejects the whole
 * course write.
 */
export function parseModuleQuiz(raw: unknown): AdminModuleQuizInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const q = raw as Record<string, unknown>;
  const questionsRaw = Array.isArray(q.questions) ? q.questions : [];
  const questions: AdminQuizQuestionInput[] = [];
  for (const row of questionsRaw) {
    if (!row || typeof row !== 'object') continue;
    const qq = row as Record<string, unknown>;
    const questionText = typeof qq.questionText === 'string' ? qq.questionText.trim() : '';
    const options = Array.isArray(qq.options)
      ? qq.options
          .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
          .map((o) => o.trim())
      : [];
    const correctIndex = typeof qq.correctIndex === 'number' ? qq.correctIndex : -1;
    if (!questionText || options.length < 2) continue;
    if (correctIndex < 0 || correctIndex >= options.length) continue;
    const points = typeof qq.points === 'number' && qq.points > 0 ? qq.points : 1;
    // Absent keeps the saved explanation; null or a blank string removes it.
    const explanation =
      typeof qq.explanation === 'string' && qq.explanation.trim()
        ? qq.explanation.trim()
        : qq.explanation === null || typeof qq.explanation === 'string'
          ? null
          : undefined;
    questions.push({
      questionText,
      options,
      correctIndex,
      points,
      ...(explanation !== undefined ? { explanation } : {}),
    });
  }
  if (questions.length === 0) return undefined;
  return {
    id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : undefined,
    title: typeof q.title === 'string' && q.title.trim() ? q.title.trim() : undefined,
    passPercentage:
      typeof q.passPercentage === 'number' && q.passPercentage > 0 && q.passPercentage <= 100
        ? q.passPercentage
        : undefined,
    attemptsAllowed:
      typeof q.attemptsAllowed === 'number' && q.attemptsAllowed > 0
        ? q.attemptsAllowed
        : undefined,
    questions,
  };
}

export function parseAdminCourseWriteBody(body: unknown): AdminCourseWriteInput | null {
  if (hasStructuredModules(body)) {
    try {
      const structured = validateStructuredCourse(body);
      return { ...(body as AdminCourseWriteInput), ...structured };
    } catch {
      return null;
    }
  }
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (!title) return null;

  const modulesRaw = Array.isArray(o.modules) ? o.modules : [];
  const modules = modulesRaw
    .map((row) => {
      if (!row || typeof row !== 'object') return null;
      const m = row as Record<string, unknown>;
      const modTitle = typeof m.title === 'string' ? m.title.trim() : '';
      if (!modTitle) return null;
      return {
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : undefined,
        title: modTitle,
        textContent: typeof m.textContent === 'string' ? m.textContent : undefined,
        videoUrl: typeof m.videoUrl === 'string' ? m.videoUrl : undefined,
        quiz: parseModuleQuiz(m.quiz),
      };
    })
    .filter(Boolean) as AdminCourseWriteInput['modules'];

  const priceRaw = o.priceAud;
  const priceAud =
    typeof priceRaw === 'number' && Number.isFinite(priceRaw)
      ? priceRaw
      : typeof priceRaw === 'string'
        ? Number.parseFloat(priceRaw)
        : 0;

  return {
    title,
    description: typeof o.description === 'string' ? o.description : undefined,
    thumbnailUrl: typeof o.thumbnailUrl === 'string' ? o.thumbnailUrl : undefined,
    introVideoUrl: typeof o.introVideoUrl === 'string' ? o.introVideoUrl : undefined,
    introThumbnailUrl: typeof o.introThumbnailUrl === 'string' ? o.introThumbnailUrl : undefined,
    slug: typeof o.slug === 'string' ? o.slug : undefined,
    isFree: Boolean(o.isFree),
    priceAud: Number.isFinite(priceAud) ? priceAud : 0,
    published: Boolean(o.published),
    cecHours: parseOptionalHours(o.cecHours),
    durationHours: parseOptionalHours(o.durationHours),
    iicrcDiscipline: parseOptionalTrimmedString(o.iicrcDiscipline),
    level: parseOptionalTrimmedString(o.level),
    category: parseOptionalTrimmedString(o.category),
    modules,
    contentDigest: typeof o.contentDigest === 'string' ? o.contentDigest : undefined,
  };
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'course';
}

async function uniqueSlug(preferred: string): Promise<string> {
  let candidate = preferred;
  for (let i = 0; i < 20; i += 1) {
    const clash = await prisma.lmsCourse.findUnique({ where: { slug: candidate } });
    if (!clash) return candidate;
    candidate = `${preferred}-${randomUUID().slice(0, 8)}`;
  }
  return `${preferred}-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function looksLikeHtml(s: string) {
  return /<[a-z][\s\S]*>/i.test(s);
}

function plainTextToHtmlBlocks(text: string): string {
  return text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

function normalizeModuleText(raw: string | undefined): string | undefined {
  const t = raw?.trim();
  if (!t) return undefined;
  return looksLikeHtml(t) ? t : plainTextToHtmlBlocks(t);
}

function normalizeModules(modules: AdminModuleInput[]): AdminModuleInput[] {
  return modules
    .map((m) => ({
      id: m.id,
      title: m.title.trim(),
      textContent: normalizeModuleText(m.textContent),
      videoUrl: m.videoUrl?.trim() || undefined,
      quiz: m.quiz,
    }))
    .filter((m) => m.title.length > 0);
}

function normalizeOptionalString(raw?: string): string | undefined {
  const t = raw?.trim();
  return t ? t : undefined;
}

function readIntroVideoFromMeta(meta: unknown): {
  introVideoUrl?: string;
  introThumbnailUrl?: string;
} {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  const m = meta as Record<string, unknown>;
  const introVideoUrl = typeof m.introVideoUrl === 'string' ? m.introVideoUrl : undefined;
  const introThumbnailUrl =
    typeof m.introThumbnailUrl === 'string' ? m.introThumbnailUrl : undefined;
  return { introVideoUrl, introThumbnailUrl };
}

function upsertIntroVideoInMeta(
  existingMeta: unknown,
  input: Pick<AdminCourseWriteInput, 'introVideoUrl' | 'introThumbnailUrl'>
): Prisma.InputJsonValue | null {
  const base =
    existingMeta && typeof existingMeta === 'object' && !Array.isArray(existingMeta)
      ? { ...(existingMeta as Record<string, unknown>) }
      : {};

  const introVideoUrl = normalizeOptionalString(input.introVideoUrl);
  const introThumbnailUrl = normalizeOptionalString(input.introThumbnailUrl);

  if (introVideoUrl) base.introVideoUrl = introVideoUrl;
  else delete base.introVideoUrl;

  if (introThumbnailUrl) base.introThumbnailUrl = introThumbnailUrl;
  else delete base.introThumbnailUrl;

  const keys = Object.keys(base);
  return keys.length > 0 ? (base as Prisma.InputJsonValue) : null;
}

type LessonDesired = {
  contentType: string;
  contentBody: string | null;
  title: string;
};

function buildDesiredLessons(
  moduleTitle: string,
  textContent?: string,
  videoUrl?: string,
  quizId?: string
): LessonDesired[] {
  const out: LessonDesired[] = [];
  if (textContent) {
    out.push({
      contentType: 'text',
      contentBody: textContent,
      title: `${moduleTitle} — Reading`,
    });
  }
  if (videoUrl) {
    out.push({
      contentType: 'video',
      contentBody: videoUrl,
      title: `${moduleTitle} — Video`,
    });
  }
  if (quizId) {
    out.push({
      contentType: 'quiz',
      contentBody: quizId,
      title: `${moduleTitle} — Knowledge check`,
    });
  }
  if (out.length === 0) {
    out.push({
      contentType: 'text',
      contentBody: `<p>${escapeHtml(moduleTitle)}</p>`,
      title: moduleTitle,
    });
  }
  return out;
}

/**
 * Upsert a module's knowledge-check quiz (LmsQuiz + questions) and return its stable id.
 * Re-uses an existing quiz id (from the caller or the module's current quiz lesson) so
 * re-writes don't orphan quizzes or lose attempt history.
 */
export async function writeModuleQuiz(
  tx: Prisma.TransactionClient,
  courseId: string,
  moduleTitle: string,
  quiz: AdminModuleQuizInput,
  existingQuizId?: string
): Promise<string> {
  const quizId = quiz.id ?? existingQuizId ?? randomUUID();
  // Defaults apply only to a new quiz. An existing quiz keeps any setting the save leaves out:
  // its title, pass mark and attempt limit are part of the lesson's content version.
  await writeOwnedQuiz(tx, {
    id: quizId,
    courseId,
    create: {
      title: quiz.title ?? `${moduleTitle} — Knowledge check`,
      passPercentage: quiz.passPercentage ?? 80,
      attemptsAllowed: quiz.attemptsAllowed ?? 3,
    },
    update: {
      ...(quiz.title !== undefined ? { title: quiz.title } : {}),
      ...(quiz.passPercentage !== undefined ? { passPercentage: quiz.passPercentage } : {}),
      ...(quiz.attemptsAllowed !== undefined ? { attemptsAllowed: quiz.attemptsAllowed } : {}),
    },
  });
  await writeQuizQuestions(tx, quizId, quiz.questions);
  return quizId;
}

/**
 * Delete any LmsQuiz for the course no longer referenced by a module quiz lesson. Keeps the
 * completion gate consistent: `allCourseQuizzesPassed` counts LmsQuiz by courseId, so an
 * orphaned quiz (no lesson to attempt) would otherwise block completion forever. Cascades
 * remove the quiz's questions + attempts.
 */
async function pruneOrphanQuizzes(
  tx: Prisma.TransactionClient,
  courseId: string,
  keepQuizIds: string[]
): Promise<void> {
  await tx.lmsQuiz.deleteMany({
    where: {
      courseId,
      ...(keepQuizIds.length > 0 ? { id: { notIn: keepQuizIds } } : {}),
    },
  });
}

export async function syncModuleLessons(
  tx: Prisma.TransactionClient,
  courseId: string,
  moduleId: string,
  moduleTitle: string,
  textContent: string | undefined,
  videoUrl: string | undefined,
  quiz: AdminModuleQuizInput | undefined,
  existingLessons: {
    id: string;
    orderIndex: number;
    contentType: string;
    contentBody: string | null;
    isPreview: boolean;
  }[],
  firstModule: boolean
): Promise<string[]> {
  let quizId: string | null = null;
  const existingQuizLesson = existingLessons.find((l) => l.contentType === 'quiz');
  if (quiz) {
    quizId = await writeModuleQuiz(
      tx,
      courseId,
      moduleTitle,
      quiz,
      existingQuizLesson?.contentBody ?? undefined
    );
  } else if (existingQuizLesson?.contentBody) {
    // The course editor sends module text and video but no quiz. Omitted is not removed: keep
    // the module's existing quiz (and its questions, explanations and attempt history).
    quizId = existingQuizLesson.contentBody;
  }

  // The course editor represents one reading, one video and one quiz per module. Only those
  // lessons are written: every other lesson (a second reading, an omitted quiz) is left exactly
  // as it is, and a kept lesson keeps its id and position, so learner progress survives and a
  // quiz lesson's content version only changes when its quiz is saved.
  const desired = buildDesiredLessons(moduleTitle, textContent, videoUrl, quizId ?? undefined);
  const sortedExisting = [...existingLessons].sort((a, b) => a.orderIndex - b.orderIndex);
  let nextOrder = sortedExisting.length
    ? sortedExisting[sortedExisting.length - 1].orderIndex + 1
    : 0;
  const createdLessons: {
    id: string;
    orderIndex: number;
    isPreview: boolean;
    contentType: string;
  }[] = [];
  const deleted = new Set<string>();
  const repointed = new Set<string>();
  for (const kind of ['text', 'video', 'quiz'] as const) {
    if (kind === 'quiz' && !quiz) continue;
    const d = desired.find((l) => l.contentType === kind);
    const ex =
      kind === 'quiz'
        ? (sortedExisting.find((e) => e.contentType === 'quiz' && e.contentBody === quizId) ??
          sortedExisting.find((e) => e.contentType === 'quiz'))
        : sortedExisting.find((e) => e.contentType === kind);
    if (d && ex && kind === 'quiz') {
      // A kept quiz lesson keeps its title (part of its content version); it is only re-pointed
      // when the saved quiz is a different one.
      if (ex.contentBody !== d.contentBody) {
        await tx.lmsLesson.update({ where: { id: ex.id }, data: { contentBody: d.contentBody } });
        repointed.add(ex.id);
      }
    } else if (d && ex) {
      await tx.lmsLesson.update({
        where: { id: ex.id },
        data: { title: d.title, contentBody: d.contentBody },
      });
    } else if (d) {
      const lesson = {
        id: randomUUID(),
        orderIndex: nextOrder++,
        // Only a reading can be the public preview (the page renders its body as text).
        isPreview:
          firstModule &&
          d.contentType === 'text' &&
          !sortedExisting.some((e) => e.contentType === 'text'),
      };
      await tx.lmsLesson.create({
        data: {
          ...lesson,
          moduleId,
          title: d.title,
          contentType: d.contentType,
          contentBody: d.contentBody,
        },
      });
      createdLessons.push({ ...lesson, contentType: d.contentType });
    } else if (ex) {
      // The editor removed this module's reading or video.
      await tx.lmsLesson.delete({ where: { id: ex.id } });
      deleted.add(ex.id);
    }
  }

  // Only the first module has a free preview, and it is always a reading: the public course page
  // renders the preview's body as text, so a video (a URL) or a quiz (a quiz id) must never be it.
  // Keep the current preview reading; otherwise use the earliest remaining reading; otherwise none.
  // Every other lesson still flagged as a preview is cleared, including in a module that is no
  // longer first after a reorder (its paid reading would otherwise stay public).
  const remaining = [...sortedExisting.filter((e) => !deleted.has(e.id)), ...createdLessons].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
  const preview = firstModule
    ? (remaining.find((l) => l.isPreview && l.contentType === 'text') ??
      remaining.find((l) => l.contentType === 'text'))
    : undefined;
  for (const l of remaining) {
    const shouldBe = l.id === preview?.id;
    if (l.isPreview !== shouldBe) {
      await tx.lmsLesson.update({ where: { id: l.id }, data: { isPreview: shouldBe } });
    }
  }

  // Every quiz the module's lessons still reference (a second quiz lesson the editor does not
  // show included), so pruning never deletes a quiz a kept lesson points to.
  const quizIds = new Set(
    sortedExisting
      .filter((e) => e.contentType === 'quiz' && e.contentBody && !repointed.has(e.id))
      .map((e) => e.contentBody as string)
  );
  if (quizId) quizIds.add(quizId);
  return [...quizIds];
}

/** LmsQuizQuestion.options is stored as `{ text }[]` JSON; normalise back to plain strings. */
function quizOptionsToStrings(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.map((o) => {
    if (o && typeof o === 'object' && typeof (o as { text?: unknown }).text === 'string') {
      return (o as { text: string }).text;
    }
    return String(o);
  });
}

export function courseToAdminDto(course: CourseWithCurriculum) {
  const structured = hasCurriculumPersistence(course) ? readAdminCourseCurriculum(course) : null;
  const { introVideoUrl, introThumbnailUrl } = readIntroVideoFromMeta(course.meta);
  const status = (course.status ?? '').toLowerCase();
  const resolved = resolveLmsCourseCecHours({
    slug: course.slug,
    cecHours: course.cecHours != null ? Number(course.cecHours) : null,
    shortDescription: course.shortDescription,
    description: course.description,
    meta: course.meta,
    durationHours: course.durationHours != null ? Number(course.durationHours) : null,
    iicrcDiscipline: course.iicrcDiscipline,
  });
  const resolvedDuration = formatLmsCourseDurationHoursLabel({
    slug: course.slug,
    durationHours: course.durationHours != null ? Number(course.durationHours) : null,
    shortDescription: course.shortDescription,
    description: course.description,
  });
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: structured ? course.description : course.description ?? '',
    thumbnailUrl: course.thumbnailUrl ?? '',
    introVideoUrl,
    introThumbnailUrl,
    isFree: course.isFree,
    priceAud: Number(course.priceAud),
    published: course.isPublished === true || status === 'published',
    workflow_status: resolveCourseWorkflowStatus(course.status, course.isPublished),
    cecHours: course.cecHours != null ? String(course.cecHours) : null,
    durationHours: course.durationHours != null ? String(course.durationHours) : null,
    iicrcDiscipline: course.iicrcDiscipline,
    level: course.level,
    category: course.category,
    resolvedCecHours: resolved != null && !isCreditHeld(course.slug) ? String(resolved) : null,
    cecMissing: !isCecExcludedSlug(course.slug) && resolved == null,
    cecOnHold: isCreditHeld(course.slug),
    cecExcluded: isCecExcludedSlug(course.slug),
    resolvedDurationHours: resolvedDuration,
    durationMissing: resolvedDuration == null,
    modules: (structured ? [...course.modules].sort((a, b) => a.orderIndex - b.orderIndex) : course.modules).map((mod) => {
      if (structured) {
        const curriculumModule = structured.modules[mod.orderIndex];
        return {
          id: mod.id, ...curriculumModule, orderIndex: mod.orderIndex,
          lessons: curriculumModule.lessons.map((lesson, index) => {
            const native = mod.lessons.find((row) => row.orderIndex === index)!;
            return { ...lesson, id: native.id, orderIndex: index,
              ...(lesson.kind === 'assessment' ? { quiz: { ...lesson.quiz, id: native.contentBody! } } : {}) };
          }),
        };
      }
      const lessons = [...mod.lessons].sort((a, b) => a.orderIndex - b.orderIndex);
      const text = lessons.find((l) => l.contentType === 'text');
      const video = lessons.find((l) => l.contentType === 'video');
      const quizLesson = lessons.find((l) => l.contentType === 'quiz');
      const quizRow = quizLesson?.contentBody
        ? course.quizzes.find((q) => q.id === quizLesson.contentBody)
        : undefined;
      const quiz = quizRow
        ? {
            id: quizRow.id,
            title: quizRow.title,
            passPercentage: quizRow.passPercentage,
            attemptsAllowed: quizRow.attemptsAllowed,
            questions: [...quizRow.questions]
              .sort((a, b) => a.orderIndex - b.orderIndex)
              .map((q) => ({
                questionText: q.questionText,
                options: quizOptionsToStrings(q.options),
                correctIndex: q.correctIndex,
                points: q.points,
                explanation: q.explanation ?? null,
              })),
          }
        : undefined;
      return {
        id: mod.id,
        title: mod.title,
        textContent: text?.contentBody ?? '',
        videoUrl: video?.contentBody ?? '',
        orderIndex: mod.orderIndex,
        ...(quiz ? { quiz } : {}),
      };
    }),
    updatedAt: course.updatedAt.toISOString(),
    contentSha256: courseContentSha256(course),
    contentDigest: courseEditorDigest(course),
  };
}

/** Matches list cards: published if `isPublished` or status is published (case-insensitive). */
const publishedWhere: Prisma.LmsCourseWhereInput = {
  OR: [
    { isPublished: true },
    { status: { equals: 'published', mode: 'insensitive' } },
  ],
};

export type CourseWorkflowStatus = 'draft' | 'in_review' | 'published';

/** Profile configuration requires both exact draft status and no legacy publication flag. */
export function isUnpublishedCourseDraft(course: {
  status?: unknown; isPublished?: unknown;
}): boolean {
  return course.status === 'draft' && course.isPublished === false;
}

export function resolveCourseWorkflowStatus(
  status: string | null | undefined,
  isPublished: boolean | null | undefined
): CourseWorkflowStatus {
  const s = (status ?? '').toLowerCase();
  if (s === 'in_review') return 'in_review';
  if (isPublished === true || s === 'published') return 'published';
  return 'draft';
}

export type AdminListCoursesOptions = {
  status?: 'all' | 'draft' | 'in_review' | 'published';
  /** Trimmed; title/slug contains, case-insensitive */
  q?: string;
  sort?: 'updated' | 'title' | 'modules';
  /** When `missing`, only courses without resolvable CEC (excludes memberships/downloads). */
  cec?: 'all' | 'missing';
};

function adminCoursesListWhere(options: AdminListCoursesOptions): Prisma.LmsCourseWhereInput {
  const status = options.status ?? 'all';
  const q = options.q?.trim();

  const parts: Prisma.LmsCourseWhereInput[] = [];

  if (status === 'published') {
    parts.push(publishedWhere);
  } else if (status === 'draft') {
    parts.push({
      AND: [
        { NOT: publishedWhere },
        { NOT: { status: { equals: 'in_review', mode: 'insensitive' } } },
      ],
    });
  } else if (status === 'in_review') {
    parts.push({ status: { equals: 'in_review', mode: 'insensitive' } });
  }

  if (q) {
    parts.push({
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  if (parts.length === 0) return {};
  if (parts.length === 1) return parts[0]!;
  return { AND: parts };
}

export async function adminListCourses(options: AdminListCoursesOptions = {}) {
  const sort = options.sort ?? 'updated';

  let orderBy: Prisma.LmsCourseOrderByWithRelationInput | Prisma.LmsCourseOrderByWithRelationInput[];
  if (sort === 'title') {
    orderBy = { title: 'asc' };
  } else if (sort === 'modules') {
    orderBy = { modules: { _count: 'desc' } };
  } else {
    orderBy = { updatedAt: 'desc' };
  }

  const rows = await prisma.lmsCourse.findMany({
    // Defensive cap on the admin course list. Far above current catalogue size;
    // move to pagination if the catalogue ever approaches this.
    take: 1000,
    where: adminCoursesListWhere(options),
    orderBy,
    include: {
      _count: { select: { modules: true } },
    },
  });

  const mapped = rows.map((c) => {
    const resolved = resolveLmsCourseCecHours({
      slug: c.slug,
      cecHours: c.cecHours != null ? Number(c.cecHours) : null,
      shortDescription: c.shortDescription,
      description: c.description,
      meta: c.meta,
      durationHours: c.durationHours != null ? Number(c.durationHours) : null,
      iicrcDiscipline: c.iicrcDiscipline,
    });
    const resolvedDuration = formatLmsCourseDurationHoursLabel({
      slug: c.slug,
      durationHours: c.durationHours != null ? Number(c.durationHours) : null,
      shortDescription: c.shortDescription,
      description: c.description,
    });
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      thumbnailUrl: c.thumbnailUrl,
      moduleCount: c._count.modules,
      isFree: c.isFree,
      priceAud: Number(c.priceAud),
      published: c.isPublished === true || String(c.status ?? '').toLowerCase() === 'published',
      workflow_status: resolveCourseWorkflowStatus(c.status, c.isPublished),
      status: c.status,
      updatedAt: c.updatedAt.toISOString(),
      category: c.category,
      level: c.level,
      iicrcDiscipline: c.iicrcDiscipline,
      cecHours: c.cecHours != null ? String(c.cecHours) : null,
      durationHours: c.durationHours != null ? String(c.durationHours) : null,
      resolvedCecHours: resolved != null && !isCreditHeld(c.slug) ? String(resolved) : null,
      cecMissing: !isCecExcludedSlug(c.slug) && resolved == null,
      cecOnHold: isCreditHeld(c.slug),
      cecExcluded: isCecExcludedSlug(c.slug),
      resolvedDurationHours: resolvedDuration,
      durationMissing: resolvedDuration == null,
    };
  });

  if (options.cec === 'missing') {
    return mapped.filter((c) => c.cecMissing);
  }
  return mapped;
}

export async function adminGetCourse(id: string): Promise<CourseWithCurriculum | null> {
  return prisma.lmsCourse.findUnique({
    where: { id },
    include: courseWithCurriculum,
  });
}

export type LmsCourseDraftInput = {
  title: string;
  slug?: string | null;
  description?: string | null;
  short_description?: string | null;
  price_aud?: number | null;
  is_free?: boolean | null;
  level?: string | null;
  category?: string | null;
  iicrc_discipline?: string | null;
  cec_hours?: number | null;
};

/**
 * Bare draft course for the instructor "New Course" flow (`POST /api/lms/courses`).
 * Modules and lessons are added afterwards in the course editor, so unlike
 * `adminCreateCourse` this does not require curriculum.
 */
export async function lmsCreateCourseDraft(input: LmsCourseDraftInput) {
  await ensureCatalogInstructor();

  const slug = await uniqueSlug(slugify(input.slug?.trim() || input.title));
  const priceNum = Number(input.price_aud);

  return prisma.lmsCourse.create({
    data: {
      id: randomUUID(),
      slug,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      shortDescription: input.short_description?.trim() || null,
      instructorId: DEFAULT_INSTRUCTOR_ID,
      status: 'draft',
      priceAud: new Prisma.Decimal(Number.isFinite(priceNum) ? priceNum : 0),
      isFree: Boolean(input.is_free),
      level: input.level?.trim() || null,
      category: input.category?.trim() || null,
      cecHours: parseOptionalHours(input.cec_hours),
      iicrcDiscipline: input.iicrc_discipline?.trim() || null,
      isPublished: false,
    },
  });
}

export async function adminCreateCourse(
  input: AdminCourseWriteInput
): Promise<CourseWithCurriculum> {
  const structured = hasStructuredModules(input) ? validateStructuredCourse(input) : null;
  const modules = structured ? structured.modules : normalizeModules(input.modules);
  if (modules.length === 0) {
    throw new Error('MODULES_REQUIRED');
  }

  // GP-776: a new course is always a draft. Publishing goes through review, a recorded approval
  // and the publish gate (adminTransitionCourseWorkflow), never through create.
  if (input.published) throw new Error('COURSE_CREATE_PUBLISHED_REFUSED');

  const preferredSlug = slugify(input.slug?.trim() || input.title);
  if (structured && getCecApproval(preferredSlug)) throw new Error('INVALID_STRUCTURED_CURRICULUM');
  if (!structured) await ensureCatalogInstructor();

  const slug = await uniqueSlug(preferredSlug);
  if (structured && getCecApproval(slug)) throw new Error('INVALID_STRUCTURED_CURRICULUM');
  const courseId = randomUUID();
  const priceAud = new Prisma.Decimal(Number.isFinite(input.priceAud) ? input.priceAud : 0);

  await prisma.$transaction(
    async (tx) => {
      if (structured) await ensureCatalogInstructor(tx);
      await tx.lmsCourse.create({
        data: {
          id: courseId,
          slug,
          title: structured?.title ?? input.title.trim(),
          description: structured ? structured.description : input.description?.trim() || null,
          shortDescription: null,
          thumbnailUrl: input.thumbnailUrl?.trim() || null,
          meta:
            upsertIntroVideoInMeta(null, {
              introVideoUrl: input.introVideoUrl,
              introThumbnailUrl: input.introThumbnailUrl,
            }) ?? undefined,
          instructorId: DEFAULT_INSTRUCTOR_ID,
          status: 'draft',
          priceAud,
          isFree: Boolean(input.isFree),
          level: input.level?.trim() || null,
          category: input.category?.trim() || null,
          cecHours: input.cecHours ?? null,
          durationHours: input.durationHours ?? null,
          iicrcDiscipline: input.iicrcDiscipline?.trim() || null,
          isPublished: false,
        },
      });

      if (structured) {
        const mapping: CurriculumPersistence = {
          format: CURRICULUM_FORMAT, mappingVersion: 1, courseId, modules: [],
        };
        for (let moduleIndex = 0; moduleIndex < structured.modules.length; moduleIndex++) {
          const curriculumModule = structured.modules[moduleIndex];
          const moduleId = randomUUID();
          await tx.lmsModule.create({ data: { id: moduleId, courseId, title: curriculumModule.title, orderIndex: moduleIndex } });
          const persistedModule: CurriculumPersistence['modules'][number] = {
            moduleId, description: curriculumModule.description, lessonBindings: [],
          };
          for (let lessonIndex = 0; lessonIndex < curriculumModule.lessons.length; lessonIndex++) {
            const lesson = curriculumModule.lessons[lessonIndex];
            const lessonId = randomUUID();
            const quizId = lesson.kind === 'assessment' ? randomUUID() : undefined;
            if (lesson.kind === 'assessment' && quizId) {
              await tx.lmsQuiz.create({ data: { id: quizId, courseId, title: lesson.title,
                passPercentage: lesson.quiz.passPercentage, attemptsAllowed: lesson.quiz.attemptsAllowed } });
              for (let questionIndex = 0; questionIndex < lesson.quiz.questions.length; questionIndex++) {
                const question = lesson.quiz.questions[questionIndex];
                await tx.lmsQuizQuestion.create({ data: {
                  quizId, ...question, options: question.options.map((text) => ({ text })), orderIndex: questionIndex,
                } });
              }
            }
            const binding = { lessonId, kind: lesson.kind, sourceLessonIndex: lesson.sourceLessonIndex,
              ...(quizId ? { quizId } : {}) };
            persistedModule.lessonBindings.push(binding);
            await tx.lmsLesson.create({ data: {
              id: lessonId, moduleId, title: lesson.title, contentType: lesson.kind === 'reading' ? 'text' : 'quiz',
              contentBody: lesson.kind === 'reading' ? lesson.textContent : quizId!, orderIndex: lessonIndex,
              isPreview: false,
              resources: [{ kind: CURRICULUM_MARKER, mappingVersion: 1, courseId, moduleId,
                lessonId, lessonKind: lesson.kind, sourceLessonIndex: lesson.sourceLessonIndex,
                ...(quizId ? { quizId } : {}) }],
            } });
          }
          mapping.modules.push(persistedModule);
        }
        const introMeta = upsertIntroVideoInMeta(null, {
          introVideoUrl: input.introVideoUrl, introThumbnailUrl: input.introThumbnailUrl,
        });
        await tx.lmsCourse.update({ where: { id: courseId }, data: {
          meta: { ...(introMeta as Record<string, Prisma.InputJsonValue> | null),
            curriculumPersistence: mapping as unknown as Prisma.InputJsonValue },
        } });
        return;
      }
      const legacyModules = modules as AdminModuleInput[];
      const usedQuizIds: string[] = [];
      for (let i = 0; i < modules.length; i += 1) {
        const m = legacyModules[i];
        const moduleId = randomUUID();
        await tx.lmsModule.create({
          data: {
            id: moduleId,
            courseId,
            title: m.title,
            orderIndex: i,
          },
        });
        const qids = await syncModuleLessons(
          tx,
          courseId,
          moduleId,
          m.title,
          m.textContent,
          m.videoUrl,
          // A new course owns no quiz yet: an id sent with it belongs to the course it was copied
          // from, so the copy gets its own.
          m.quiz && { ...m.quiz, id: undefined },
          [],
          i === 0
        );
        usedQuizIds.push(...qids);
      }
      await pruneOrphanQuizzes(tx, courseId, usedQuizIds);
    },
    ADMIN_COURSE_WRITE_TX_OPTIONS
  );

  return prisma.lmsCourse.findUniqueOrThrow({
    where: { id: courseId },
    include: courseWithCurriculum,
  });
}

export async function adminUpdateCourse(
  id: string,
  input: AdminCourseWriteInput
): Promise<CourseWithCurriculum> {
  if (hasStructuredModules(input)) throw new Error('STRUCTURED_CURRICULUM_EDIT_BLOCKED');
  const modules = normalizeModules(input.modules);
  if (modules.length === 0) {
    throw new Error('MODULES_REQUIRED');
  }

  const priceAud = new Prisma.Decimal(Number.isFinite(input.priceAud) ? input.priceAud : 0);
  const published = Boolean(input.published);

  await prisma.$transaction(
    async (tx) => {
      // Lock first, then read: every check and the save itself work from this one copy.
      await tx.$executeRaw`SELECT id FROM lms_courses WHERE id = ${id}::uuid FOR UPDATE`;
      const existing = await tx.lmsCourse.findUnique({ where: { id }, include: courseWithCurriculum });
      if (!existing) throw new Error('NOT_FOUND');
      if (hasCurriculumPersistence(existing)) throw new Error('STRUCTURED_CURRICULUM_EDIT_BLOCKED');

      // GP-776: saving the form never publishes. A course reaches published only through the
      // workflow publish gate. A live course may stay published (published: true) or be taken down.
      const wasPublished =
        resolveCourseWorkflowStatus(existing.status, existing.isPublished) === 'published';
      if (published && !wasPublished) throw new Error('COURSE_PUBLISH_REQUIRES_WORKFLOW');
      // The form replaces whole lessons, so it may only be saved over the content it loaded.
      if (input.contentDigest !== courseEditorDigest(existing)) {
        throw new Error('COURSE_CONTENT_CHANGED');
      }
      // A live course's content was approved (or predates the gate). Changing what learners read
      // while it stays published is refused; take it back to draft, edit, then review it again.
      const guardLiveContent = published && wasPublished;
      const liveSha256 = guardLiveContent ? courseContentSha256(existing) : null;

      await tx.lmsCourse.update({
        where: { id },
        data: {
          title: input.title.trim(),
          description: input.description?.trim() || null,
          thumbnailUrl: input.thumbnailUrl?.trim() || null,
          meta:
            upsertIntroVideoInMeta(existing.meta, {
              introVideoUrl: input.introVideoUrl,
              introThumbnailUrl: input.introThumbnailUrl,
            }) ?? undefined,
          // A live course that stays live keeps its stored state untouched: writing 'published'
          // here would make a row with status 'draft' or 'unlisted' and the legacy
          // is_published flag set go public without the gate (GP-776).
          ...(guardLiveContent ? {} : { status: 'draft', isPublished: false }),
          priceAud,
          isFree: Boolean(input.isFree),
          ...(input.cecHours !== undefined ? { cecHours: input.cecHours } : {}),
          ...(input.durationHours !== undefined ? { durationHours: input.durationHours } : {}),
          ...(input.iicrcDiscipline !== undefined
            ? { iicrcDiscipline: input.iicrcDiscipline?.trim() || null }
            : {}),
          ...(input.level !== undefined ? { level: input.level?.trim() || null } : {}),
          ...(input.category !== undefined ? { category: input.category?.trim() || null } : {}),
        },
      });

      const existingById = new Map(existing.modules.map((m) => [m.id, m]));
      const keptIds = new Set<string>();
      const usedQuizIds: string[] = [];

      for (let i = 0; i < modules.length; i += 1) {
        const m = modules[i];
        let moduleId: string;
        const prev = m.id && existingById.get(m.id);
        let qids: string[];

        if (prev) {
          moduleId = prev.id;
          keptIds.add(moduleId);
          await tx.lmsModule.update({
            where: { id: moduleId },
            data: { title: m.title, orderIndex: i },
          });
          const lessons = await tx.lmsLesson.findMany({ where: { moduleId } });
          qids = await syncModuleLessons(
            tx,
            id,
            moduleId,
            m.title,
            m.textContent,
            m.videoUrl,
            m.quiz,
            lessons.map((l) => ({
              id: l.id,
              orderIndex: l.orderIndex,
              contentType: l.contentType,
              contentBody: l.contentBody,
              isPreview: l.isPreview,
            })),
            i === 0
          );
        } else {
          moduleId = randomUUID();
          await tx.lmsModule.create({
            data: {
              id: moduleId,
              courseId: id,
              title: m.title,
              orderIndex: i,
            },
          });
          qids = await syncModuleLessons(
            tx,
            id,
            moduleId,
            m.title,
            m.textContent,
            m.videoUrl,
            m.quiz,
            [],
            i === 0
          );
        }
        usedQuizIds.push(...qids);
      }

      for (const mod of existing.modules) {
        if (!keptIds.has(mod.id)) {
          await tx.lmsModule.delete({ where: { id: mod.id } });
        }
      }

      await pruneOrphanQuizzes(tx, id, usedQuizIds);

      if (liveSha256 !== null) {
        const after = await tx.lmsCourse.findUnique({ where: { id }, include: courseWithCurriculum });
        if (!after || courseContentSha256(after) !== liveSha256) {
          throw new Error('PUBLISHED_COURSE_CONTENT_LOCKED');
        }
      }
    },
    ADMIN_COURSE_WRITE_TX_OPTIONS
  );

  return prisma.lmsCourse.findUniqueOrThrow({
    where: { id },
    include: courseWithCurriculum,
  });
}

export async function adminDeleteCourse(id: string): Promise<void> {
  const existing = await prisma.lmsCourse.findUnique({ where: { id } });
  if (!existing) {
    throw new Error('NOT_FOUND');
  }
  // WS6: refuse to hard-delete a course carrying filed IICRC CEC compliance
  // records (now FK-RESTRICT-protected). Archive (unpublish) instead — a delete
  // would either erase the regulatory trail or fail with an opaque FK error.
  const cecCount = await prisma.lmsIicrcCecSubmission.count({ where: { courseId: id } });
  if (cecCount > 0) {
    throw new Error('COURSE_HAS_CEC_RECORDS');
  }
  await prisma.lmsCourse.delete({ where: { id } });
}

export const ADMIN_BULK_PUBLICATION_MAX_IDS = 200;

/**
 * Set publication state for many courses (same rules as create/update: `status` + `isPublished`).
 */
export async function adminBulkSetCoursePublication(
  ids: string[],
  published: boolean
): Promise<number> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) {
    throw new Error('NO_IDS');
  }
  if (unique.length > ADMIN_BULK_PUBLICATION_MAX_IDS) {
    throw new Error('TOO_MANY_IDS');
  }
  // GP-776: bulk may take courses down, never put them live. Each course is published on its
  // own through review, a recorded approval and the publish gate.
  if (published) throw new Error('BULK_PUBLISH_REFUSED');

  const result = await prisma.lmsCourse.updateMany({
    where: { id: { in: unique } },
    data: {
      status: published ? 'published' : 'draft',
      isPublished: published,
    },
  });
  return result.count;
}

/**
 * Permanently delete many courses (cascade removes modules and lessons).
 */
export async function adminBulkDeleteCourses(ids: string[]): Promise<number> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) {
    throw new Error('NO_IDS');
  }
  if (unique.length > ADMIN_BULK_PUBLICATION_MAX_IDS) {
    throw new Error('TOO_MANY_IDS');
  }

  // WS6: exclude courses carrying filed IICRC CEC compliance records (now
  // FK-RESTRICT-protected) — including one in a deleteMany would P2003 and fail
  // the whole batch. The returned count reflects only the courses actually deleted.
  const withCec = await prisma.lmsIicrcCecSubmission.findMany({
    where: { courseId: { in: unique } },
    select: { courseId: true },
    distinct: ['courseId'],
  });
  const blocked = new Set(withCec.map((r) => r.courseId));
  const deletable = unique.filter((id) => !blocked.has(id));
  if (deletable.length === 0) {
    return 0;
  }

  const result = await prisma.lmsCourse.deleteMany({
    where: { id: { in: deletable } },
  });
  return result.count;
}

export type CourseWorkflowAction = 'save_draft' | 'submit_review' | 'approve' | 'publish';

/**
 * Move a course through draft -> in_review -> (approve) -> published (GP-776).
 *
 * `approve` records the acting admin's approval of the current content, and is allowed only in
 * review. `publish` is allowed only when the publish gate (course-publish-gate.ts) reports no
 * blocker, which includes an approval of exactly the current content; it records who published.
 * Both run under a row lock so an edit cannot slip between the check and the write.
 */
export async function adminTransitionCourseWorkflow(
  courseId: string,
  action: CourseWorkflowAction,
  actorEmail: string
): Promise<CourseWorkflowStatus> {
  if (action === 'approve' || action === 'publish') {
    const actor = actorEmail.trim();
    if (!actor) throw new Error('ACTOR_REQUIRED');
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM lms_courses WHERE id = ${courseId}::uuid FOR UPDATE`;
      const course = await tx.lmsCourse.findUnique({
        where: { id: courseId },
        include: courseWithCurriculum,
      });
      if (!course) throw new Error('NOT_FOUND');
      const contentSha256 = courseContentSha256(course);
      if (action === 'approve') {
        if (resolveCourseWorkflowStatus(course.status, course.isPublished) !== 'in_review') {
          throw new CoursePublishBlockedError([
            { check: 'workflow', message: 'Only a course in review can be approved. Select Submit for review first.' },
          ]);
        }
        await tx.lmsCourseApproval.create({
          data: {
            courseRef: course.id,
            courseSlug: course.slug,
            action: 'approve',
            actorEmail: actor,
            contentSha256,
          },
        });
        return 'in_review';
      }
      const approval = await tx.lmsCourseApproval.findFirst({
        where: { courseRef: course.id, action: 'approve' },
        orderBy: { createdAt: 'desc' },
      });
      const blockers = evaluatePublishGate(course, approval);
      if (blockers.length > 0 || !approval) throw new CoursePublishBlockedError(blockers);
      await tx.lmsCourse.update({
        where: { id: courseId },
        data: { status: 'published', isPublished: true },
      });
      await tx.lmsCourseApproval.create({
        data: {
          courseRef: course.id,
          courseSlug: course.slug,
          action: 'publish',
          actorEmail: actor,
          contentSha256,
          approvalRef: approval.id,
        },
      });
      return 'published';
    }, ADMIN_COURSE_WRITE_TX_OPTIONS);
  }

  const status = action === 'submit_review' ? 'in_review' : 'draft';
  await prisma.lmsCourse.update({
    where: { id: courseId },
    data: { status, isPublished: false },
  });
  return resolveCourseWorkflowStatus(status, false);
}
