// @vitest-environment jsdom
/**
 * The IICRC disclaimer reaches the learner on the first screen of the course (DECISIONS #63): on
 * lesson 1, on the first module's overview, and on whatever screen opens while no lesson is
 * complete (a link into a later lesson). It does not follow the learner through the course.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({
  query: '',
  completed: [false, false],
  // One object for every render, as the real provider gives: a new one each time reloads the lesson.
  user: { id: 'u1' },
}));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: state.user, loading: false, refreshUser: vi.fn(async () => {}) }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(state.query),
}));
vi.mock('@/lib/api/client', () => {
  class ApiClientError extends Error {}
  const lesson = (n: number) => ({
    id: `lesson-${n}`,
    title: `Lesson ${n}`,
    order_index: 0,
    content_type: 'pdf',
    is_preview: false,
    completed: state.completed[n - 1],
  });
  return {
    ApiClientError,
    apiClient: {
      get: vi.fn(async (url: string) => {
        const course = { id: 'c1', title: 'A course', slug: 'a-course', thumbnail_url: null };
        const lessonNumber = /^\/api\/lms\/lessons\/lesson-(\d)$/.exec(url)?.[1];
        if (lessonNumber) {
          return {
            lesson: {
              ...lesson(Number(lessonNumber)),
              title: `Opened lesson ${lessonNumber}`,
              content_body: null,
              drive_file_id: null,
              duration_minutes: null,
              course_id: 'c1',
            },
            resources: [],
            enrollment_id: 'e1',
            course,
          };
        }
        if (url === '/api/lms/notes/me') return [];
        if (!url.endsWith('/curriculum')) throw new Error(`unexpected GET ${url}`);
        return {
          course,
          enrollment_id: 'e1',
          modules: [1, 2].map((n) => ({
            id: `module-${n}`,
            title: `Module ${n}`,
            order_index: n - 1,
            lessons: [lesson(n)],
          })),
          resume_lesson_id: 'lesson-1',
        };
      }),
      post: vi.fn(async () => ({})),
      patch: vi.fn(async () => ({})),
      put: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
  };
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

let LearnCourseShell: (typeof import('./LearnCourseShell'))['LearnCourseShell'];
let root: Root | undefined;
let container: HTMLDivElement | undefined;

async function open(query: string, completed: boolean[]): Promise<string> {
  state.query = query;
  state.completed = completed;
  const host = document.createElement('div');
  container = host;
  document.body.appendChild(host);
  const opened = createRoot(host);
  root = opened;
  await act(async () => {
    opened.render(createElement(LearnCourseShell, { slug: 'a-course', startNotice: 'THE-NOTICE' }));
  });
  for (let i = 0; i < 10; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  // The course and the asked-for screen rendered, so an absent notice is not a loading or error screen.
  expect(host.textContent).toContain('A course');
  const lessonNumber = /lesson=lesson-(\d)/.exec(query)?.[1];
  if (lessonNumber) expect(host.textContent).toContain(`Opened lesson ${lessonNumber}`);
  return host.textContent ?? '';
}

describe('LearnCourseShell start notice', () => {
  // Loaded once, outside the per-test limit: the first import of the shell is slow on a busy machine.
  beforeAll(async () => {
    ({ LearnCourseShell } = await import('./LearnCourseShell'));
  }, 120_000);

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it('shows on lesson 1, even when the learner comes back to it', async () => {
    expect(await open('lesson=lesson-1', [true, false])).toContain('THE-NOTICE');
  });

  it('shows on the first module overview', async () => {
    expect(await open('module=module-1', [true, false])).toContain('THE-NOTICE');
  });

  it('shows on a later lesson while nothing is complete', async () => {
    expect(await open('lesson=lesson-2', [false, false])).toContain('THE-NOTICE');
  });

  it('does not show on a later lesson once the course is under way', async () => {
    expect(await open('lesson=lesson-2', [true, false])).not.toContain('THE-NOTICE');
  });
});
