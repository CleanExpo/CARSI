import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  KNOWLEDGE_CHECK_TARGETS,
  KnowledgeCheckRefusal,
  applyKnowledgeCheck,
  knowledgeCheckFileName,
  lessonContentSha256,
  planKnowledgeCheck,
  type CourseSnapshot,
  type KnowledgeCheckWriteDb,
} from './knowledge-check';
import type { QuizzesFile } from './quiz-seed';

const SEED_DIR = join(process.cwd(), 'data', 'seed');
const load = (slug: string) =>
  JSON.parse(readFileSync(join(SEED_DIR, knowledgeCheckFileName(slug)), 'utf8')) as QuizzesFile;

// Synthetic lesson text stands in for the paid course text (not in the repo); the target is the
// real Structural Drying target with its fingerprint swapped for this text's.
const LESSONS = Array.from({ length: KNOWLEDGE_CHECK_TARGETS[0]!.expectedLessonCount }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  contentBody: `<p>Reading ${i + 1}</p>`,
}));
const T = { ...KNOWLEDGE_CHECK_TARGETS[0]!, expectedLessonContentSha256: lessonContentSha256(LESSONS) };
const FILE = load(T.slug);

function snap(over: Partial<CourseSnapshot> = {}): CourseSnapshot {
  return {
    course: { id: T.courseId, slug: T.slug, status: 'published', isPublished: true },
    moduleOrderIndexes: [0, 1, 2],
    moduleTitles: ['One', 'Two', 'Three'],
    lessons: LESSONS,
    courseQuizCount: 0,
    quizIdTaken: false,
    moduleIdTaken: false,
    lessonIdTaken: false,
    ...over,
  };
}

describe('knowledge-check targets and files', () => {
  it('every target has a quiz file for its slug whose one quiz id is the pinned id', () => {
    for (const t of KNOWLEDGE_CHECK_TARGETS) {
      const f = load(t.slug);
      expect(f.courseSlug).toBe(t.slug);
      expect(f.quizzes.map((q) => q.quizId)).toEqual([t.quizId]);
      expect(f.status).toBe('draft');
    }
  });

  it('every pinned id is distinct', () => {
    const ids = KNOWLEDGE_CHECK_TARGETS.flatMap((t) => [t.courseId, t.quizId, t.moduleId, t.lessonId]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('planKnowledgeCheck', () => {
  it('plans a final quiz module and a lesson linking the quiz, in the catalogue quiz-lesson shape', () => {
    const r = planKnowledgeCheck(T, FILE, snap());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.module).toEqual({ id: T.moduleId, courseId: T.courseId, title: 'Knowledge check', orderIndex: 3 });
    expect(r.plan.lesson).toMatchObject({
      id: T.lessonId,
      moduleId: T.moduleId,
      contentType: 'quiz',
      contentBody: T.quizId,
      resources: [{ label: 'Course knowledge check', url: `quiz:${T.quizId}` }],
      durationMinutes: null,
    });
    expect(r.plan.questionCount).toBe(FILE.quizzes[0]!.questions.length);
  });

  it.each<[string, Partial<CourseSnapshot>, RegExp]>([
    ['course missing', { course: null }, /no course with slug/],
    ['a different course holds the slug', { course: { id: 'other', slug: T.slug, status: 'published', isPublished: true } }, /not the pinned/],
    ['course unpublished', { course: { id: T.courseId, slug: T.slug, status: 'draft', isPublished: false } }, /not published/],
    ['a lesson was added', { lessons: [...LESSONS, { id: 'extra', contentBody: 'x' }] }, /lessons, expected .*content changed/],
    ['a lesson was removed', { lessons: LESSONS.slice(1) }, /lessons, expected .*content changed/],
    [
      'a lesson text was edited, count unchanged',
      { lessons: LESSONS.map((l, i) => (i === 3 ? { ...l, contentBody: '<p>Rewritten</p>' } : l)) },
      /lesson text differs/,
    ],
    ['course already has a quiz', { courseQuizCount: 1 }, /already has 1 quiz/],
    ['quiz id already used', { quizIdTaken: true }, /quiz id .* already exists/],
    ['module id already used', { moduleIdTaken: true }, /module id .* already exists/],
    ['lesson id already used', { lessonIdTaken: true }, /lesson id .* already exists/],
    ['a Knowledge check module exists', { moduleTitles: ['One', 'knowledge check'] }, /already has a "Knowledge check" module/],
  ])('refuses when %s', (_name, over, re) => {
    const r = planKnowledgeCheck(T, FILE, snap(over));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reasons.join('\n')).toMatch(re);
  });

  it('every pinned fingerprint is a sha256 and the fingerprint ignores lesson order', () => {
    for (const t of KNOWLEDGE_CHECK_TARGETS) expect(t.expectedLessonContentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(lessonContentSha256([...LESSONS].reverse())).toBe(lessonContentSha256(LESSONS));
  });

  it('refuses a malformed quiz file instead of throwing', () => {
    const bad = { courseSlug: T.slug, quizzes: [null] } as unknown as QuizzesFile;
    const r = planKnowledgeCheck(T, bad, snap());
    expect(r.ok).toBe(false);
  });

  it('refuses a file for another course or with a different quiz id', () => {
    const other = load(KNOWLEDGE_CHECK_TARGETS[1]!.slug);
    const r = planKnowledgeCheck(T, other, snap());
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reasons.join('\n')).toMatch(/is for "introduction-to-air-quality-fundamentals"/);
    expect(r.reasons.join('\n')).toMatch(/is not the pinned/);
  });
});

describe('applyKnowledgeCheck', () => {
  function db(over: Partial<CourseSnapshot> = {}) {
    const s = snap(over);
    const calls: string[] = [];
    const added: { id: string; contentBody: string }[] = [];
    const d = {
      $queryRaw: vi.fn(async () => {
        calls.push('lock');
        return [];
      }),
      lmsCourse: { findUnique: vi.fn(async () => s.course) },
      lmsModule: {
        findMany: vi.fn(async () => s.moduleOrderIndexes.map((o, i) => ({ orderIndex: o, title: s.moduleTitles[i]! }))),
        count: vi.fn(async () => (s.moduleIdTaken ? 1 : 0)),
        create: vi.fn(async () => calls.push('module')),
      },
      lmsLesson: {
        count: vi.fn(async () => (s.lessonIdTaken ? 1 : 0)),
        findMany: vi.fn(async () => [...s.lessons, ...added]),
        create: vi.fn(async ({ data }: { data: { id: string; contentBody: string } }) => {
          added.push(data);
          calls.push('lesson');
        }),
      },
      lmsQuiz: {
        count: vi.fn(async ({ where }: { where: { id?: string } }) => ('id' in where ? (s.quizIdTaken ? 1 : 0) : s.courseQuizCount)),
        findUnique: vi.fn(async () => null),
        upsert: vi.fn(async ({ create }: { create: { courseId: string } }) => {
          calls.push('quiz');
          return { courseId: create.courseId };
        }),
      },
      lmsQuizQuestion: {
        findMany: vi.fn(async () => []),
        deleteMany: vi.fn(async () => ({})),
        update: vi.fn(async () => ({})),
        create: vi.fn(async () => calls.push('question')),
      },
    };
    return { d: d as unknown as KnowledgeCheckWriteDb, calls };
  }

  it('locks the course, then writes the module, the lesson and the quiz it opens', async () => {
    const { d, calls } = db();
    await applyKnowledgeCheck(d, T, FILE);
    expect(calls.slice(0, 3)).toEqual(['lock', 'lock', 'lock']);
    expect(calls).toEqual(expect.arrayContaining(['quiz', 'module', 'lesson']));
    expect(calls.filter((c) => c === 'question')).toHaveLength(FILE.quizzes[0]!.questions.length);
    expect(calls.indexOf('lesson')).toBeGreaterThan(calls.indexOf('module'));
    // The quiz writer refuses a quiz that no lesson opens, so the lesson must be there first.
    expect(calls.indexOf('quiz')).toBeGreaterThan(calls.indexOf('lesson'));
  });

  it('writes nothing when the re-read under the lock no longer matches', async () => {
    const { d, calls } = db({ courseQuizCount: 1 });
    await expect(applyKnowledgeCheck(d, T, FILE)).rejects.toBeInstanceOf(KnowledgeCheckRefusal);
    expect(calls).toEqual(['lock', 'lock', 'lock']);
  });
});
