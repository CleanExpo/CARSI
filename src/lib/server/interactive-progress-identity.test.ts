import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { WATER_DAMAGE_HAZARD_LESSON_ID } from '@/lib/lms/interactive-lesson-ids';
import { WATER_DAMAGE_INTERACTIVE_PILOT as experience } from '@/lib/lms/interactive-experience-data';

/**
 * A page can stay open for one learner while the browser signs in as another. Scenario progress
 * is completion evidence, so it is only read or saved for the learner the page names.
 */
const mocks = vi.hoisted(() => ({
  claims: vi.fn(),
  staff: vi.fn(),
  context: vi.fn(),
  touch: vi.fn(),
  read: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock('@/lib/server/auth-from-request', () => ({ getSessionClaimsFromRequest: mocks.claims }));
vi.mock('@/lib/server/course-prerequisites', async (original) => ({
  ...(await original<typeof import('@/lib/server/course-prerequisites')>()),
  findEnrolledCoursePrerequisiteBlock: vi.fn(async () => null),
}));
vi.mock('@/lib/server/upstream-api', () => ({ getUpstreamBaseUrl: () => null }));
vi.mock('@/lib/server/enrollment-service', () => ({
  ensureStaffEnrollmentForLesson: mocks.staff,
  getLessonContextForStudent: mocks.context,
  touchLessonProgress: mocks.touch,
}));
vi.mock('@/lib/server/enrollment-row-lock', async (original) => ({
  ...(await original<typeof import('@/lib/server/enrollment-row-lock')>()),
  withLockedEnrollment: (_tx: unknown, _args: unknown, run: () => Promise<unknown>) => run(),
}));
vi.mock('@/lib/prisma', () => {
  const lmsLessonProgress = { findUnique: mocks.read, upsert: mocks.upsert };
  return {
    prisma: {
      lmsLessonProgress,
      $transaction: (run: (tx: unknown) => unknown) => run({ lmsLessonProgress }),
    },
  };
});

const progress = await import('../../../app/api/lms/lessons/[lessonId]/interactive-progress/route');
const lesson = await import('../../../app/api/lms/lessons/[lessonId]/route');

const ctx = { params: Promise.resolve({ lessonId: WATER_DAMAGE_HAZARD_LESSON_ID }) };
const ids = experience.activities.map((a) => a.id);

function request(method: 'GET' | 'PUT', learner: string | null, completedActivityIds = ids) {
  return new NextRequest('http://localhost/progress', {
    method,
    headers: learner === null ? {} : { 'x-carsi-learner-id': learner },
    ...(method === 'PUT'
      ? {
          body: JSON.stringify({
            experienceId: experience.id,
            snapshot: { activityIndex: 0, completedActivityIds, earnedXp: 0 },
          }),
        }
      : {}),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('DATABASE_URL', 'postgresql://synthetic:synthetic@localhost/unused-no-connect');
  mocks.claims.mockResolvedValue({ sub: 'learner-b' });
  mocks.read.mockResolvedValue(null);
  mocks.context.mockResolvedValue({
    enrollmentId: 'enrolment-b',
    lesson: {
      id: WATER_DAMAGE_HAZARD_LESSON_ID,
      contentType: 'text',
      resources: [],
      module: { courseId: 'c', course: { slug: 'water-damage-restoration-fundamentals' } },
    },
  });
});
afterEach(() => vi.unstubAllEnvs());

describe('scenario progress is bound to the learner on the page', () => {
  it.each([null, '', 'learner-a'])(
    'refuses a page naming %s before touching any record',
    async (id) => {
      expect((await progress.PUT(request('PUT', id), ctx)).status).toBe(401);
      expect((await progress.GET(request('GET', id), ctx)).status).toBe(401);
      for (const effect of [mocks.staff, mocks.context, mocks.read, mocks.upsert]) {
        expect(effect).not.toHaveBeenCalled();
      }
    }
  );

  it.each([null, '', 'learner-a'])('refuses to load a lesson page naming %s', async (id) => {
    expect((await lesson.GET(request('GET', id), ctx)).status).toBe(401);
    for (const effect of [mocks.staff, mocks.context, mocks.touch, mocks.read]) {
      expect(effect).not.toHaveBeenCalled();
    }
    expect((await lesson.GET(request('GET', 'learner-b'), ctx)).status).toBe(200);
  });

  it('saves for the matching learner, and an older empty save removes nothing', async () => {
    mocks.read.mockResolvedValue({
      interactiveProgress: {
        [experience.id]: { activityIndex: 5, completedActivityIds: ids, earnedXp: 0 },
      },
    });
    const res = await progress.PUT(request('PUT', 'learner-b', []), ctx);
    expect(res.status).toBe(200);
    const saved = mocks.upsert.mock.calls[0]![0];
    expect(saved.where.studentId_lessonId.studentId).toBe('learner-b');
    expect(saved.update.interactiveProgress[experience.id].completedActivityIds).toEqual(ids);
  });
});
