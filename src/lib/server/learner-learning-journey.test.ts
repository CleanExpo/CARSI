/**
 * GP-432: a voided quiz attempt was cancelled by an admin, so the learning journey must not
 * report it as a skill gap.
 */
import { describe, expect, it, vi } from 'vitest';

const quizReads = vi.hoisted(() => [] as Array<{ where: unknown }>);

vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsEnrollment: { findMany: vi.fn(async () => []) },
    lmsQuizAttempt: {
      findMany: vi.fn(async (args: { where: unknown }) => {
        quizReads.push(args);
        return [];
      }),
    },
    lmsLesson: { findMany: vi.fn(async () => []) },
    lmsCourse: { findMany: vi.fn(async () => []) },
    lmsLessonProgress: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock('@/lib/server/learning-pathways', () => ({
  resolveDbPathwayNext: vi.fn(async () => null),
}));
vi.mock('@/lib/server/renewal-summary', () => ({
  getNextCourseRecommendationsForStudent: vi.fn(async () => []),
}));

import { getLearnerLearningJourney } from '@/lib/server/learner-learning-journey';

describe('getLearnerLearningJourney quiz gaps', () => {
  it('reads only this learner’s attempts that have not been voided', async () => {
    await getLearnerLearningJourney('student-1');
    expect(quizReads.map((q) => q.where)).toEqual([{ studentId: 'student-1', voidedAt: null }]);
  });
});
