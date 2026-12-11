// @vitest-environment jsdom
/**
 * GP-829: after a failed quiz attempt, the learner must start the next attempt with a clean
 * answer sheet.
 *
 * The defect: the failed answers stayed in the saved lesson checkpoint (the server never clears
 * it after an attempt). "Try again", leaving and returning, or reloading all rebuilt the quiz
 * from that draft, so every question was already answered, progress read N/N and "Submit
 * assessment" was enabled. One click then spent another of the three attempts on the same
 * wrong answers.
 *
 * This renders the real LearnCourseShell, the real CheckpointController and the real
 * QuizPlayer, and fakes only the network: a small stateful checkpoint server that stores the
 * last saved draft, exactly as the real checkpoint route does.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'learner@example.test' };
const LESSON_ID = '22222222-2222-4222-8222-222222222222';
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const Q1 = '44444444-4444-4444-8444-444444444444';
const Q2 = '55555555-5555-4555-8555-555555555555';

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: USER, loading: false, refreshUser: vi.fn(async () => {}) }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(`lesson=${LESSON_ID}`),
}));
vi.mock('@/lib/api/client', () => {
  class ApiClientError extends Error {}
  return {
    ApiClientError,
    apiClient: {
      get: vi.fn(async (url: string) => {
        if (url.endsWith('/curriculum')) return curriculum;
        if (url === '/api/lms/notes/me') return [];
        throw new Error(`unexpected GET ${url}`);
      }),
      post: vi.fn(async () => ({})),
      patch: vi.fn(async () => ({})),
      put: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
  };
});
// Page chrome that is not under test and would otherwise need its own data.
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

const curriculum = {
  course: { id: 'course-1', title: 'Water Damage Restoration', slug: 'wrt', thumbnail_url: null },
  enrollment_id: 'enrol-1',
  modules: [
    {
      id: 'module-1',
      title: 'Module 1',
      order_index: 0,
      lessons: [
        {
          id: LESSON_ID,
          title: 'Knowledge check',
          order_index: 0,
          content_type: 'quiz',
          is_preview: false,
          completed: false,
        },
      ],
    },
  ],
  resume_lesson_id: LESSON_ID,
};

const content = {
  lesson: {
    id: LESSON_ID,
    title: 'Knowledge check',
    content_type: 'quiz',
    content_body: null,
    drive_file_id: null,
    duration_minutes: null,
    is_preview: false,
    order_index: 0,
    course_id: 'course-1',
  },
  resources: [],
  course: { id: 'course-1', slug: 'wrt', title: 'Water Damage Restoration' },
  quiz: {
    id: QUIZ_ID,
    title: 'Module 1 knowledge check',
    pass_percentage: 80,
    time_limit_minutes: null,
    attempts_allowed: 3,
    attempts_used: 0,
    questions: [
      {
        id: Q1,
        question_text: 'Which reading shows wet timber?',
        question_type: 'single_choice' as const,
        options: [{ text: 'Below the dry standard' }, { text: 'Above the dry standard' }],
        order_index: 0,
        points: 1,
      },
      {
        id: Q2,
        question_text: 'What comes first on site?',
        question_type: 'single_choice' as const,
        options: [{ text: 'Safety assessment' }, { text: 'Start drying' }],
        order_index: 1,
        points: 1,
      },
    ],
  },
};

type Saved = { position: { kind: string; value: number }; answers: Record<string, number> };

/** The stateful fake: it keeps the last saved draft across remounts, like the real route. */
let server: { revision: number; checkpoint: Saved | null; patches: Saved[]; attempts: number };

function checkpointResponse() {
  return {
    content,
    contentVersion: 'v1',
    revision: server.revision,
    stale: false,
    checkpoint: server.checkpoint
      ? { version: 1, revision: server.revision, contentVersion: 'v1', ...server.checkpoint }
      : null,
    passedAttempt: null,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const method = init?.method ?? 'GET';
  if (url.endsWith('/checkpoint')) {
    if (method === 'GET') return json(checkpointResponse());
    const body = JSON.parse(String(init?.body)) as Saved & { expectedRevision: number };
    if (body.expectedRevision !== server.revision) return json({ detail: 'conflict' }, 409);
    server.revision += 1;
    server.checkpoint = { position: body.position, answers: body.answers };
    server.patches.push(server.checkpoint);
    return json(checkpointResponse());
  }
  if (url.endsWith('/attempt') && method === 'POST') {
    server.attempts += 1;
    return json({
      attempt_id: `attempt-${server.attempts}`,
      score_percent: 0,
      passed: false,
      pass_percentage: 80,
      correct_count: 0,
      question_count: 2,
      attempts_remaining: 3 - server.attempts,
      feedback: [],
    });
  }
  throw new Error(`unexpected fetch ${method} ${url}`);
}

let container: HTMLDivElement;
let root: Root;

async function flush(ms = 0) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function mountShell() {
  const { LearnCourseShell } = await import('./LearnCourseShell');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(LearnCourseShell, { slug: 'wrt' }));
  });
  for (let i = 0; i < 10; i += 1) await flush();
}

function unmountShell() {
  act(() => root.unmount());
  container.remove();
}

function button(label: string) {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === label
  ) as HTMLButtonElement | undefined;
}

async function click(el: Element | undefined) {
  if (!el) throw new Error('element not found');
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush();
}

/** Answer every question wrongly and submit, as the learner in the defect report did. */
async function failAttempt() {
  if (button('Begin assessment')) await click(button('Begin assessment'));
  for (const [qid, wrong] of [
    [Q1, 0],
    [Q2, 1],
  ] as const) {
    // The player shows one question at a time; go to each and pick the wrong option.
    const nav = Array.from(container.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.startsWith(`Question ${qid === Q1 ? 1 : 2},`)
    );
    if (nav) await click(nav);
    const radio = container.querySelector(
      `input[type="radio"][name="${qid}"][value="${wrong}"]`
    ) as HTMLInputElement | null;
    await click(radio ?? undefined);
  }
  expect(button('Submit assessment')?.disabled).toBe(false);
  await click(button('Submit assessment'));
  for (let i = 0; i < 10; i += 1) await flush();
  expect(container.textContent).toContain('Try again');
}

function checkedRadios() {
  return container.querySelectorAll('input[type="radio"]:checked').length;
}

/** The next attempt starts clean: nothing selected and no way to submit without answering. */
async function expectCleanQuiz() {
  if (button('Begin assessment')) await click(button('Begin assessment'));
  expect(checkedRadios()).toBe(0);
  expect(container.textContent).not.toContain('2/2');
  expect(button('Submit assessment')?.disabled ?? true).toBe(true);
}

beforeEach(() => {
  server = { revision: 1, checkpoint: null, patches: [], attempts: 0 };
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (container?.isConnected) unmountShell();
  vi.unstubAllGlobals();
});

describe('GP-829 failed quiz attempt starts the next attempt clean', () => {
  it('positive control: the learner can answer and submit, and the answers are saved as a draft', async () => {
    await mountShell();
    await failAttempt();
    expect(server.attempts).toBe(1);
    // Before submitting, the selected answers reached the saved checkpoint.
    expect(server.patches.some((p) => Object.keys(p.answers).length === 2)).toBe(true);
  });

  it('Try again reopens the quiz with no answers selected and Submit disabled', async () => {
    await mountShell();
    await failAttempt();
    await click(button('Try again'));
    await expectCleanQuiz();
    expect(server.attempts).toBe(1);
  });

  it('the saved draft is cleared, so leaving and returning also starts clean', async () => {
    await mountShell();
    await failAttempt();
    await flush(800); // past the checkpoint save debounce
    expect(server.checkpoint).toEqual({ position: { kind: 'quiz', value: 0 }, answers: {} });

    unmountShell();
    await mountShell();
    await expectCleanQuiz();
    expect(server.attempts).toBe(1);
  });
});
