/**
 * #137: `status` is the canonical publication flag. The learning journey recommends courses from
 * two readers (the next pathway step and the suggested courses). Neither may offer a draft course
 * that still carries the legacy `isPublished` flag, and both must offer a published course whose
 * legacy flag is unset.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type CourseRow = Record<string, unknown> & { slug: string; status: string; isPublished: boolean };
type Where = Record<string, unknown>;

/** Answers `lmsCourse.findMany` filters the way the database would; unknown filters throw. */
const db = vi.hoisted(() => {
  const matches = (row: CourseRow, where: Where): boolean =>
    Object.entries(where).every(([key, condition]) => {
      if (key === 'OR') return (condition as Where[]).some((branch) => matches(row, branch));
      if (key === 'slug') return !(condition as { notIn: string[] }).notIn.includes(row.slug);
      if (key === 'isPublished') return row.isPublished === condition;
      if (key === 'status') {
        if (typeof condition === 'string') return row.status === condition;
        const { equals, mode } = condition as { equals: string; mode?: string };
        return mode === 'insensitive'
          ? row.status.toLowerCase() === equals.toLowerCase()
          : row.status === equals;
      }
      throw new Error(`fake lmsCourse.findMany does not model the "${key}" filter`);
    });
  return { matches };
});

const COMPLETED_AT = new Date('2026-01-15T00:00:00Z');

function course(slug: string, status: string, isPublished: boolean): CourseRow {
  return {
    id: `c-${slug}`,
    slug,
    title: slug,
    description: null,
    shortDescription: null,
    thumbnailUrl: null,
    status,
    isPublished,
    cecHours: null,
    meta: null,
    iicrcDiscipline: 'AMRT',
  };
}

// The draft is listed first, so a reader that admits it picks it first.
const CATALOGUE = [course('draft-amrt', 'draft', true), course('live-amrt', 'Published', false)];

const COMPLETED_WRT_ENROLMENT = {
  id: 'enrolment-1',
  status: 'completed',
  completedAt: COMPLETED_AT,
  firstCompletedAt: COMPLETED_AT,
  certificateIssuedAt: null,
  lastAccessedLessonId: null,
  course: {
    ...course('finished-wrt', 'published', true),
    iicrcDiscipline: 'WRT',
    modules: [
      { lessons: [{ id: 'lesson-1', title: 'Lesson', contentType: 'text', resources: null }] },
    ],
  },
};

vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsUser: {
      findUnique: vi.fn(async () => ({
        iicrcMemberNumber: null,
        iicrcExpiryDate: null,
        onboarding: null,
      })),
    },
    lmsEnrollment: { findMany: vi.fn(async () => [COMPLETED_WRT_ENROLMENT]) },
    lmsLessonProgress: {
      findMany: vi.fn(async () => [
        {
          lessonId: 'lesson-1',
          completed: true,
          completedAt: COMPLETED_AT,
          lastAccessedAt: COMPLETED_AT,
          interactiveProgress: null,
        },
      ]),
    },
    lmsQuizAttempt: { findMany: vi.fn(async () => []) },
    lmsLesson: { findMany: vi.fn(async () => []) },
    lmsLearningPathway: { findMany: vi.fn(async () => []) },
    lmsCourse: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        CATALOGUE.filter((row) => db.matches(row, where))
      ),
    },
  },
}));

import { getLearnerLearningJourney } from '@/lib/server/learner-learning-journey';

describe('learning journey recommendations follow canonical publication status', () => {
  const savedDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgres://test';
  });

  afterEach(() => {
    process.env.DATABASE_URL = savedDbUrl;
  });

  it('the fallback pathway step is the published course, never the draft', async () => {
    const journey = await getLearnerLearningJourney('student-1');
    expect(journey.pathway_next?.slug).toBe('live-amrt');
  });

  it('the suggested courses are the published course, never the draft', async () => {
    const journey = await getLearnerLearningJourney('student-1');
    expect(journey.course_recommendations.map((r) => r.slug)).toEqual(['live-amrt']);
  });
});
