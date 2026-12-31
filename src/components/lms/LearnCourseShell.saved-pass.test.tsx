// @vitest-environment jsdom
/**
 * A learner who passed a quiz, but left before pressing Continue, must still be able to continue
 * after the quiz questions are edited.
 *
 * The defect: an edit changes the lesson's content version, so the saved draft goes stale and the
 * pass stops matching the current version. The screen then showed the quiz again instead of
 * Continue. With no attempts left, nothing on the page worked, although the server still held the
 * pass and accepted it.
 *
 * This renders the real LearnCourseShell, CheckpointController and QuizPlayer, and fakes only the
 * network. The fake server refuses to complete the lesson without a pass, as the real one does.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'learner@example.test' };
const NEXT_ID = '66666666-6666-4666-8666-666666666666';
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
vi.mock('@/components/lms/LearnerCourseOutline', () => ({
  LearnerCourseOutline: ({ onSelectLesson }: { onSelectLesson: (id: string) => void }) =>
    createElement('button', { onClick: () => onSelectLesson(NEXT_ID) }, 'Outline: next lesson'),
}));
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
        {
          id: NEXT_ID,
          title: 'Next lesson',
          order_index: 1,
          content_type: 'text',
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
    attempts_used: 3,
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
let server: {
  revision: number;
  /** The version the saved draft belongs to. 'v1' is before the edit. */
  draftVersion: string;
  /** The version of the lesson and quiz as they are now. */
  version: string;
  checkpoint: Saved | null;
  pass: { version: string } | null;
  attemptsUsed: number;
  attempts: number;
  completed: number;
  openedNext: boolean;
  failNextSave: boolean;
};

function checkpointResponse() {
  const stale = server.checkpoint !== null && server.draftVersion !== server.version;
  return {
    content: { ...content, quiz: { ...content.quiz, attempts_used: server.attemptsUsed } },
    contentVersion: server.version,
    revision: server.revision,
    stale,
    checkpoint:
      server.checkpoint && !stale
        ? {
            version: 1,
            revision: server.revision,
            contentVersion: server.version,
            ...server.checkpoint,
          }
        : null,
    passedAttempt: server.pass
      ? {
          id: 'attempt-1',
          scorePercent: 80,
          passed: true,
          createdAt: '2026-12-01T00:00:00.000Z',
          versionVerified: server.pass.version === server.version,
        }
      : null,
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
  if (url.includes(NEXT_ID)) {
    server.openedNext = true;
    return json({ detail: 'not under test' }, 404);
  }
  const method = init?.method ?? 'GET';
  if (url.endsWith('/checkpoint')) {
    if (method === 'GET') return json(checkpointResponse());
    const body = JSON.parse(String(init?.body)) as Saved & {
      expectedRevision: number;
      contentVersion: string;
      reset?: boolean;
    };
    const stale = server.checkpoint !== null && server.draftVersion !== server.version;
    if (
      body.expectedRevision !== server.revision ||
      body.contentVersion !== server.version ||
      (stale && !body.reset)
    )
      return json({ detail: 'conflict' }, 409);
    server.revision += 1;
    server.draftVersion = server.version;
    server.checkpoint = { position: body.position, answers: body.answers };
    return json(checkpointResponse());
  }
  if (url.endsWith('/progress') && method === 'PATCH') {
    if (server.failNextSave) {
      server.failNextSave = false;
      return json({ detail: 'Something went wrong. Please try again.' }, 500);
    }
    if (!server.pass) return json({ detail: 'Pass the quiz to complete this lesson.' }, 409);
    server.completed += 1;
    return json({ ok: true });
  }
  if (url.endsWith('/attempt') && method === 'POST') {
    server.attempts += 1;
    server.pass = { version: server.version };
    return json({ attempt_id: 'attempt-1', score_percent: 100, passed: true, pass_percentage: 80 });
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

async function settle() {
  for (let i = 0; i < 10; i += 1) await flush();
}

beforeEach(() => {
  server = {
    revision: 1,
    draftVersion: 'v1',
    version: 'v2',
    checkpoint: { position: { kind: 'quiz', value: 1 }, answers: { [Q1]: 1, [Q2]: 0 } },
    pass: { version: 'v1' },
    attemptsUsed: 3,
    attempts: 0,
    completed: 0,
    openedNext: false,
    failNextSave: false,
  };
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (container?.isConnected) unmountShell();
  vi.unstubAllGlobals();
});

describe('a saved pass still lets the learner continue after the questions change', () => {
  it('no attempts left, draft from before the edit: Continue completes the lesson', async () => {
    await mountShell();
    expect(container.textContent).toContain('You have already passed this quiz');
    expect(container.textContent).not.toContain('No attempts remaining');
    expect(container.textContent).not.toContain('Reset the saved draft to continue');
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
    expect(server.attempts).toBe(0);
  });

  it('no attempts left, draft already reset: Continue shows in place of the quiz', async () => {
    server.draftVersion = server.version;
    await mountShell();
    expect(button('Begin assessment')).toBeUndefined();
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('no saved draft, attempts left: the learner is not sent back to sit the quiz', async () => {
    server.checkpoint = null;
    server.attemptsUsed = 1;
    await mountShell();
    expect(button('Begin assessment')).toBeUndefined();
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('a pass on the current questions still shows the usual result and Continue', async () => {
    server.draftVersion = server.version;
    server.pass = { version: server.version };
    await mountShell();
    expect(container.textContent).toContain('Assessment passed');
    expect(container.textContent).not.toContain('You have already passed this quiz');
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('another session moved the draft on: Continue still works', async () => {
    await mountShell();
    server.revision += 1;
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('the quiz changes while the result is on screen: Continue stays and works', async () => {
    server.draftVersion = server.version;
    server.pass = { version: server.version };
    await mountShell();
    server.version = 'v3';
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await settle();
    expect(container.textContent).toContain('You have already passed this quiz');
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('the learner passes, then the quiz changes before Continue: they can still continue', async () => {
    server.pass = null;
    server.checkpoint = { position: { kind: 'quiz', value: 1 }, answers: { [Q1]: 1, [Q2]: 0 } };
    server.draftVersion = server.version;
    server.attemptsUsed = 2;
    await mountShell();
    await click(button('Submit assessment'));
    await settle();
    expect(container.textContent).toContain('Assessment passed');
    server.version = 'v3';
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await settle();
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('the out-of-date draft does not trap them: they can open another lesson instead', async () => {
    await mountShell();
    await click(button('Outline: next lesson'));
    await settle();
    expect(server.openedNext).toBe(true);
    expect(server.completed).toBe(0);
  });

  it('the quiz changes again just before the click: one click is still enough', async () => {
    await mountShell();
    server.version = 'v3';
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('the save fails once: the learner sees an error and can try again', async () => {
    await mountShell();
    server.failNextSave = true;
    await click(button('Continue'));
    await settle();
    expect(container.textContent).toContain('Please try again.');
    expect(server.completed).toBe(0);
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
  });

  it('the server no longer accepts the pass: the page stops saying that it counts', async () => {
    await mountShell();
    server.pass = null;
    await click(button('Continue'));
    await settle();
    expect(container.textContent).not.toContain('You have already passed this quiz');
    expect(button('Continue')).toBeUndefined();
    expect(server.completed).toBe(0);
  });
});

describe('a learner who has not passed cannot skip the quiz', () => {
  it.each([
    ['attempts left', 1],
    ['no attempts left', 3],
  ])('%s: no Continue, before or after the draft is reset', async (_label, used) => {
    server.pass = null;
    server.attemptsUsed = used;
    await mountShell();
    expect(button('Continue')).toBeUndefined();
    unmountShell();
    server.draftVersion = server.version;
    await mountShell();
    expect(button('Continue')).toBeUndefined();
    expect(container.textContent).not.toContain('You have already passed this quiz');
    expect(server.completed).toBe(0);
  });
});
