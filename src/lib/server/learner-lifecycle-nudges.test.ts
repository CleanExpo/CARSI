/**
 * Which enrolments the lifecycle nudges act on: the course's `status` decides publication
 * (#137, not the legacy `isPublished` column), and completions are read with the one completed
 * status list.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = {
  id: string;
  studentId: string;
  courseId: string;
  status: string;
  enrolledAt: Date;
  lastAccessedLessonId: string | null;
  student: Record<string, unknown>;
  course: { slug: string; title: string; status: string | null; isPublished: boolean | null };
};

const state = vi.hoisted(() => ({
  active: [] as unknown[],
  completed: [] as unknown[],
  wheres: [] as Array<{ status: unknown }>,
  created: [] as string[],
  one: null as unknown,
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsEnrollment: {
      findMany: vi.fn(async ({ where }: { where: { status: unknown } }) => {
        state.wheres.push(where);
        return where.status === 'active' ? state.active : state.completed;
      }),
      findUnique: vi.fn(async () => state.one),
    },
    lmsLessonProgress: { findFirst: vi.fn(async () => null) },
    lmsNotification: { findUnique: vi.fn(async () => null) },
  },
}));
vi.mock('@/lib/server/learner-lifecycle-flag', () => ({
  isLearnerLifecycleNudgesEnabled: () => true,
  isLearnerLifecycleEmailsEnabled: () => false,
}));
vi.mock('@/lib/server/notifications', () => ({
  createNotification: vi.fn(async ({ dedupeKey }: { dedupeKey: string }) => {
    state.created.push(dedupeKey);
    return { created: true };
  }),
}));
vi.mock('@/lib/server/first-lesson', () => ({ getFirstLessonLearnPath: vi.fn(async () => null) }));
vi.mock('@/lib/server/email', () => ({ isEmailConfigured: () => false }));
vi.mock('@/lib/server/transactional-email', () => ({ sendLearnerLifecycleEmail: vi.fn() }));

import {
  notifyEnrollmentCourseComplete,
  runLearnerLifecycleNudges,
} from '@/lib/server/learner-lifecycle-nudges';

const NOW = new Date('2026-11-30T00:00:00Z');

function row(id: string, status: string, courseStatus: string | null, legacy: boolean): Row {
  return {
    id,
    studentId: `student-${id}`,
    courseId: 'course-1',
    status,
    enrolledAt: new Date('2026-11-20T00:00:00Z'),
    lastAccessedLessonId: null,
    student: {
      email: 'learner@example.test',
      fullName: 'Learner',
      resumeReminderOptIn: null,
      isVerified: true,
      isActive: true,
    },
    course: { slug: 'course', title: 'Course', status: courseStatus, isPublished: legacy },
  };
}

const CASES = [
  ['published, legacy flag false', 'published', false, true],
  ['published in another case', 'Published', false, true],
  ['draft, legacy flag true', 'draft', true, false],
  ['no status, legacy flag true', null, true, false],
] as const;

describe('learner lifecycle nudges: publication follows course status', () => {
  beforeEach(() => {
    state.active = [];
    state.completed = [];
    state.wheres = [];
    state.created = [];
    state.one = null;
  });

  it.each(CASES)('not-started nudge: %s', async (_label, status, legacy, sends) => {
    state.active = [row('a1', 'active', status, legacy)];
    const result = await runLearnerLifecycleNudges(NOW, { dryRun: true });
    expect(result.failures).toEqual([]);
    expect(result.would_dispatch).toBe(sends ? 1 : 0);
  });

  it.each(CASES)('completion sweep: %s', async (_label, status, legacy, sends) => {
    state.completed = [row('c1', 'completed', status, legacy)];
    const result = await runLearnerLifecycleNudges(NOW, { dryRun: true });
    expect(result.failures).toEqual([]);
    expect(result.would_dispatch).toBe(sends ? 1 : 0);
  });

  it.each(CASES)('completion notice: %s', async (_label, status, legacy, sends) => {
    state.one = row('c2', 'completed', status, legacy);
    await expect(notifyEnrollmentCourseComplete('c2')).resolves.toBe(sends);
    expect(state.created).toHaveLength(sends ? 1 : 0);
  });

  it('reads completions with both completed spellings and nothing else', async () => {
    await runLearnerLifecycleNudges(NOW, { dryRun: true });
    expect(state.wheres.map((w) => w.status)).toEqual(['active', { in: ['completed', 'complete'] }]);
  });
});
