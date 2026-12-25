// @vitest-environment jsdom
/** A lesson request that fails late must not replace what the next learner is looking at. */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { LearnCourseShell } from './LearnCourseShell';

const LESSON_ID = '22222222-2222-4222-8222-222222222222';
const state = vi.hoisted(() => ({
  user: { id: 'learner-a', email: 'a@example.test' },
  failFirst: (_e: Error) => {},
  lessonLoads: [] as string[],
}));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: state.user, loading: false, refreshUser: vi.fn() }),
}));
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
const params = vi.hoisted(() => new URLSearchParams());
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => params }));
vi.mock('@/lib/api/client', () => {
  class ApiClientError extends Error {}
  const get = async (url: string, options?: { headers?: Record<string, string> }) => {
    if (url.endsWith('/curriculum')) return curriculum;
    if (!url.startsWith('/api/lms/lessons/')) return [];
    const learner = options?.headers?.['x-carsi-learner-id'] ?? '';
    state.lessonLoads.push(learner);
    if (learner === 'learner-a') {
      return new Promise((_, reject) => (state.failFirst = reject));
    }
    return { lesson, resources: [], course: curriculum.course, quiz: null };
  };
  return { ApiClientError, apiClient: { get, post: vi.fn(), patch: vi.fn(), put: vi.fn() } };
});
vi.mock('@/components/layout/CampusTopBar', () => ({ CampusTopBar: () => null }));
vi.mock('@/components/lms/LearnerCourseOutline', () => ({ LearnerCourseOutline: () => null }));
vi.mock('@/components/lms/LearnerCourseProgress', () => ({ LearnerCourseProgress: () => null }));
vi.mock('@/components/lms/LearnerLearningJourneyPanel', () => ({
  LearnerLearningJourneyPanel: () => null,
}));
vi.mock('@/components/lms/LearnerLessonNotes', () => ({ LearnerLessonNotes: () => null }));
vi.mock('@/components/lms/ReviewAsk', () => ({ ReviewAsk: () => null }));
vi.mock('@/components/lms/ProgressSharePrompt', () => ({ ProgressSharePrompt: () => null }));
vi.mock('@/components/lms/CourseCompletionBanner', () => ({ CourseCompletionBanner: () => null }));
vi.mock('@/components/lms/LessonPlayer', () => ({ LessonPlayer: () => <p>lesson is showing</p> }));

const lesson = {
  id: LESSON_ID,
  title: 'Site sheet',
  content_type: 'pdf',
  content_body: null,
  drive_file_id: null,
  duration_minutes: null,
  is_preview: false,
  order_index: 0,
  course_id: 'course-1',
};
const curriculum = {
  course: { id: 'course-1', title: 'Course', slug: 'course', thumbnail_url: null },
  enrollment_id: 'enrol-1',
  modules: [
    {
      id: 'module-1',
      title: 'Module 1',
      order_index: 0,
      lessons: [{ ...lesson, completed: false }],
    },
  ],
  resume_lesson_id: LESSON_ID,
};

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
afterEach(cleanup);

it('ignores a late failure for the learner who has left', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const view = render(<LearnCourseShell slug="course" />);
  await settle();
  state.user = { id: 'learner-b', email: 'b@example.test' };
  view.rerender(<LearnCourseShell slug="course" />);
  await settle();
  expect(state.lessonLoads).toEqual(['learner-a', 'learner-b']);
  screen.getByText('lesson is showing');

  state.failFirst(new Error('Unauthorized'));
  await settle();
  screen.getByText('lesson is showing');
  expect(screen.queryByText('Unauthorized')).toBeNull();
});
