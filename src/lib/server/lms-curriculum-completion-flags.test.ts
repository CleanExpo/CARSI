import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * The learner page opens the certificate and says "Assessment passed" from these two flags, so
 * the server, not the page, decides both (browser journeys, 30/12/2026).
 */
const mocks = vi.hoisted(() => ({ passed: vi.fn(), done: [] as string[], status: 'active' }));

vi.mock('@/lib/server/auth-from-request', () => ({
  getSessionClaimsFromRequest: async () => ({ sub: 'student-1', role: 'student' }),
}));
vi.mock('@/lib/server/upstream-api', () => ({ getUpstreamBaseUrl: () => null }));
vi.mock('@/lib/server/enrollment-service', () => ({
  ensureAdminEnrollmentForCourse: vi.fn(),
  hasPassedCourseAssessments: mocks.passed,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsCourse: {
      findUnique: async () => ({
        id: 'course-1',
        slug: 'plain',
        title: 'Plain',
        thumbnailUrl: null,
        category: null,
        meta: null,
        quizzes: [],
        modules: [
          {
            id: 'm1',
            title: 'Module 1',
            orderIndex: 0,
            lessons: ['l1', 'l2'].map((id, orderIndex) => ({
              id,
              title: id,
              orderIndex,
              contentType: 'text',
              isPreview: false,
              resources: [],
            })),
          },
        ],
      }),
    },
    lmsEnrollment: {
      findUnique: async () => ({ id: 'e1', status: mocks.status, lastAccessedLessonId: null }),
    },
    lmsLessonProgress: {
      findMany: async () => mocks.done.map((lessonId) => ({ lessonId, completed: true })),
    },
  },
}));

import { GET } from '../../../app/api/lms/courses/[slug]/curriculum/route';

async function flags() {
  const res = await GET(new NextRequest('http://localhost/api/lms/courses/plain/curriculum'), {
    params: Promise.resolve({ slug: 'plain' }),
  });
  expect(res.status).toBe(200);
  const { course_completed, assessment_passed } = await res.json();
  return { course_completed, assessment_passed };
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://synthetic:synthetic@localhost/unused-no-connect');
  mocks.passed.mockReset().mockResolvedValue(false);
  mocks.done = [];
  mocks.status = 'active';
});
afterEach(() => vi.unstubAllEnvs());

describe('curriculum completion flags', () => {
  it('claims nothing, and asks nothing extra, while lessons remain', async () => {
    mocks.done = ['l1'];
    mocks.passed.mockResolvedValue(true);
    expect(await flags()).toEqual({ course_completed: false, assessment_passed: false });
    expect(mocks.passed).not.toHaveBeenCalled();
  });

  it('lessons done but the enrolment not completed is not a completed course', async () => {
    mocks.done = ['l1', 'l2'];
    expect(await flags()).toEqual({ course_completed: false, assessment_passed: false });
  });

  it('a completed course without an assessment does not claim one', async () => {
    mocks.done = ['l1', 'l2'];
    mocks.status = 'completed';
    expect(await flags()).toEqual({ course_completed: true, assessment_passed: false });
  });

  it('a completed course with its assessments passed says so', async () => {
    mocks.done = ['l1', 'l2'];
    mocks.status = 'completed';
    mocks.passed.mockResolvedValue(true);
    expect(await flags()).toEqual({ course_completed: true, assessment_passed: true });
    expect(mocks.passed).toHaveBeenCalledExactlyOnceWith('course-1', 'student-1');
  });
});
