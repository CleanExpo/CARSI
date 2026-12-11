import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * GP-829 (defect 2): the dashboard's "Continue learning" link chose the most recently opened
 * lesson, so a learner who had just finished a lesson (or reopened an earlier one to review)
 * was sent back to it instead of on to the first lesson they still have to do.
 */

const mocks = vi.hoisted(() => ({ enrollments: vi.fn(), progress: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsEnrollment: { findMany: mocks.enrollments },
    lmsLessonProgress: { findMany: mocks.progress },
  },
}));

import { getResumeSnapshotForStudent } from './learner-dashboard-data';

function enrolment(slug: string, lastAccessedLessonId: string | null = null) {
  return {
    id: `enrolment-${slug}`,
    studentId: 'learner',
    status: 'active',
    lastAccessedLessonId,
    course: {
      title: `Course ${slug}`,
      slug,
      description: null,
      shortDescription: null,
      modules: [
        {
          lessons: [
            { id: `${slug}-1`, title: 'Lesson 1' },
            { id: `${slug}-2`, title: 'Lesson 2' },
          ],
        },
        { lessons: [{ id: `${slug}-3`, title: 'Knowledge check' }] },
      ],
    },
  };
}

describe('Continue learning resumes at the first unfinished lesson (GP-829)', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgresql://synthetic.invalid/test');
    mocks.enrollments.mockReset();
    mocks.progress.mockReset();
  });

  it('positive control: a learner part-way through resumes at the lesson they have not finished', async () => {
    mocks.enrollments.mockResolvedValue([enrolment('wrt')]);
    mocks.progress.mockResolvedValue([
      { lessonId: 'wrt-1', completed: true, lastAccessedAt: new Date(1) },
      { lessonId: 'wrt-2', completed: false, lastAccessedAt: new Date(2) },
    ]);
    const snapshot = await getResumeSnapshotForStudent('learner');
    expect(snapshot?.lesson_id).toBe('wrt-2');
    expect(snapshot?.lesson_index).toBe(2);
  });

  it('does not send the learner back to a lesson they just finished', async () => {
    mocks.enrollments.mockResolvedValue([enrolment('wrt')]);
    mocks.progress.mockResolvedValue([
      { lessonId: 'wrt-1', completed: true, lastAccessedAt: new Date(1) },
      { lessonId: 'wrt-2', completed: true, lastAccessedAt: new Date(2) },
    ]);
    const snapshot = await getResumeSnapshotForStudent('learner');
    expect(snapshot?.lesson_id).toBe('wrt-3');
    expect(snapshot?.lesson_title).toBe('Knowledge check');
    expect(snapshot?.lesson_index).toBe(3);
    expect(snapshot?.resume_href).toBe('/dashboard/learn/wrt?lesson=wrt-3');
  });

  it('a review of an earlier finished lesson does not move the resume point back', async () => {
    mocks.enrollments.mockResolvedValue([enrolment('wrt')]);
    mocks.progress.mockResolvedValue([
      { lessonId: 'wrt-1', completed: true, lastAccessedAt: new Date(5) },
      { lessonId: 'wrt-2', completed: false, lastAccessedAt: new Date(2) },
    ]);
    const snapshot = await getResumeSnapshotForStudent('learner');
    expect(snapshot?.lesson_id).toBe('wrt-2');
  });

  it('still picks the most recently used course', async () => {
    mocks.enrollments.mockResolvedValue([enrolment('old'), enrolment('new')]);
    mocks.progress.mockResolvedValue([
      { lessonId: 'old-1', completed: false, lastAccessedAt: new Date(1) },
      { lessonId: 'new-1', completed: true, lastAccessedAt: new Date(9) },
    ]);
    const snapshot = await getResumeSnapshotForStudent('learner');
    expect(snapshot?.course_slug).toBe('new');
    expect(snapshot?.lesson_id).toBe('new-2');
  });

  it('a course never opened is not offered as Continue learning', async () => {
    mocks.enrollments.mockResolvedValue([enrolment('wrt')]);
    mocks.progress.mockResolvedValue([]);
    expect(await getResumeSnapshotForStudent('learner')).toBeNull();
  });
});
