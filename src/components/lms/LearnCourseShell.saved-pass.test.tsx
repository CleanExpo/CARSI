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
 * network. The fake server follows the real one: a pass belongs to one quiz, a quiz lesson is
 * refused without a pass on the quiz it holds now, a reading needs none, and only the exact
 * addresses and bodies the real routes accept will do.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'learner@example.test' };
const OTHER_USER = { id: '88888888-8888-4888-8888-888888888888', email: 'other@example.test' };
let currentUser = USER;
const NEXT_ID = '66666666-6666-4666-8666-666666666666';
const LESSON_ID = '22222222-2222-4222-8222-222222222222';
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const QUIZ_B = '77777777-7777-4777-8777-777777777777';
const Q1 = '44444444-4444-4444-8444-444444444444';
const Q2 = '55555555-5555-4555-8555-555555555555';

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: currentUser, loading: false, refreshUser: vi.fn(async () => {}) }),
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
        if (url === '/api/lms/courses/wrt/curriculum') return curriculumNow();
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

/** The course outline as the server would send it now. */
function curriculumNow() {
  const [mod] = curriculum.modules;
  return {
    ...curriculum,
    course: { ...curriculum.course, is_onboarding: server.onboarding },
    modules: [
      {
        ...mod,
        lessons: (server.quizLast ? [...mod.lessons].reverse() : mod.lessons).map((lesson) =>
          lesson.id === LESSON_ID
            ? {
                ...lesson,
                completed: server.lessonComplete,
                content_type: server.quizId ? 'quiz' : 'text',
              }
            : lesson
        ),
      },
    ],
  };
}

type Saved = { position: { kind: string; value: number }; answers: Record<string, number> };

/** The stateful fake: it keeps the last saved draft across remounts, like the real route. */
let server: {
  revision: number;
  /** The version the saved draft belongs to. 'v1' is before the edit. */
  draftVersion: string;
  /** The version of the lesson and quiz as they are now. */
  version: string;
  checkpoint: Saved | null;
  /** The quiz in the lesson now. Null once the lesson is a reading. */
  quizId: string | null;
  pass: { version: string; quizId?: string } | null;
  attemptsUsed: number;
  attempts: number;
  /** Saves that marked the lesson complete. */
  completed: number;
  lessonComplete: boolean;
  openedNext: boolean;
  /** Fail the next save: before it happens, or after (the reply is lost). */
  failNextSave: false | 'before' | 'after';
  /** Fail this many of the next lesson checks, as a dropped connection would. */
  failChecks: number;
  onboarding: boolean;
  /** Put the quiz lesson last. */
  quizLast: boolean;
};

/** The pass counts only for the quiz that is in the lesson now. */
function passNow() {
  return server.pass && server.quizId && (server.pass.quizId ?? QUIZ_ID) === server.quizId
    ? server.pass
    : null;
}

function checkpointResponse() {
  const stale = server.checkpoint !== null && server.draftVersion !== server.version;
  const pass = passNow();
  const swapped = server.quizId === QUIZ_B;
  return {
    content: {
      ...content,
      lesson: server.quizId
        ? content.lesson
        : { ...content.lesson, content_type: 'text', content_body: '<p>New reading text.</p>' },
      quiz: server.quizId
        ? {
            ...content.quiz,
            id: server.quizId,
            attempts_used: swapped ? 0 : server.attemptsUsed,
            questions: content.quiz.questions.map((question) => ({
              ...question,
              question_text: `${swapped ? 'Quiz B: ' : ''}${question.question_text}`,
            })),
          }
        : null,
    },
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
    passedAttempt: pass
      ? {
          id: 'attempt-1',
          scorePercent: 80,
          passed: true,
          createdAt: '2026-12-01T00:00:00.000Z',
          versionVerified: pass.version === server.version,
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
  const method = init?.method ?? 'GET';
  if (url === `/api/lms/lessons/${NEXT_ID}/checkpoint` && method === 'GET') {
    server.openedNext = true;
    return json({ detail: 'not under test' }, 404);
  }
  if (url === `/api/lms/lessons/${LESSON_ID}/checkpoint`) {
    if (method === 'GET') {
      if (server.failChecks > 0) {
        server.failChecks -= 1;
        throw new TypeError('Failed to fetch');
      }
      return json(checkpointResponse());
    }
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
  if (url === `/api/lms/lessons/${LESSON_ID}/progress` && method === 'PATCH') {
    // An un-mark, or a body the real route would reject, is never what Continue should send.
    expect(JSON.parse(String(init?.body))).toEqual({ completed: true });
    const fail = server.failNextSave;
    server.failNextSave = false;
    if (fail === 'before') return json({ detail: 'Something went wrong. Please try again.' }, 500);
    if (server.quizId && !passNow())
      return json(
        { detail: 'Pass the quiz to complete this lesson.', code: 'quiz_not_passed' },
        409
      );
    server.completed += 1;
    server.lessonComplete = true;
    if (fail === 'after') throw new TypeError('Failed to fetch');
    return json({ ok: true });
  }
  if (url === `/api/lms/quizzes/${server.quizId}/attempt` && method === 'POST') {
    const body = JSON.parse(String(init?.body)) as { contentVersion: string };
    if (body.contentVersion !== server.version) return json({ detail: 'conflict' }, 409);
    server.attempts += 1;
    server.pass = { version: server.version, quizId: server.quizId ?? undefined };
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

/** The learner comes back to the tab, which makes the page check with the server. */
async function returnToTab() {
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  await settle();
}

/** The new quiz can really be sat, not only named. */
async function openQuizB() {
  await click(button('Begin assessment'));
  expect(container.textContent).toContain('Quiz B: ');
}

const LAPSED = 'This lesson has changed since you passed its quiz.';
const PANEL = 'You have already passed this quiz';

/** Put a different quiz in the lesson. The learner's pass is on the old one. */
function swapQuiz() {
  server.quizId = QUIZ_B;
  server.version = 'v3';
}

/** Take the quiz out of the lesson and put a reading there. */
function replaceWithReading() {
  server.quizId = null;
  server.version = 'v3';
}

async function settle() {
  for (let i = 0; i < 10; i += 1) await flush();
}

beforeEach(() => {
  currentUser = USER;
  server = {
    revision: 1,
    draftVersion: 'v1',
    version: 'v2',
    checkpoint: { position: { kind: 'quiz', value: 1 }, answers: { [Q1]: 1, [Q2]: 0 } },
    quizId: QUIZ_ID,
    pass: { version: 'v1' },
    attemptsUsed: 3,
    attempts: 0,
    completed: 0,
    lessonComplete: false,
    openedNext: false,
    failNextSave: false,
    failChecks: 0,
    onboarding: false,
    quizLast: false,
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
    await returnToTab();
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
    await returnToTab();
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
    server.failNextSave = 'before';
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

describe('the page follows what the lesson holds now', () => {
  /** A pass on screen, either as the saved-pass panel or as the ordinary result. */
  const openWith = async (view: 'panel' | 'result') => {
    if (view === 'result') {
      server.draftVersion = server.version;
      server.pass = { version: server.version };
    }
    await mountShell();
    expect(container.textContent).toContain(view === 'panel' ? PANEL : 'Assessment passed');
  };

  it.each(['panel', 'result'] as const)(
    'a different quiz, noticed on return (%s): the old pass goes and the new quiz can be reached',
    async (view) => {
      await openWith(view);
      swapQuiz();
      await returnToTab();
      expect(container.textContent).not.toContain(PANEL);
      expect(container.textContent).not.toContain('Assessment passed');
      expect(button('Reset draft')).toBeDefined();
      vi.stubGlobal('confirm', () => true);
      await click(button('Reset draft'));
      await settle();
      await openQuizB();
      expect(server.completed).toBe(0);
    }
  );

  it.each(['panel', 'result'] as const)(
    'a different quiz, not noticed until Continue (%s): nothing is completed and the pass goes',
    async (view) => {
      await openWith(view);
      swapQuiz();
      await click(button('Continue'));
      await settle();
      expect(server.completed).toBe(0);
      expect(server.openedNext).toBe(false);
      expect(container.textContent).not.toContain(PANEL);
      expect(container.textContent).not.toContain('Assessment passed');
      expect(container.textContent).toContain(LAPSED);
      vi.stubGlobal('confirm', () => true);
      await click(button('Reset draft'));
      await settle();
      expect(button('Begin assessment')).toBeDefined();
      expect(container.textContent).not.toContain(LAPSED);
    }
  );

  it('the save is refused and every later check fails: the pass still goes', async () => {
    await mountShell();
    // The quiz is swapped between the page's own check and its save.
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        swapQuiz();
        server.failChecks = 99;
      }
      return real(input, init);
    });
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(0);
    expect(container.textContent).not.toContain(PANEL);
  });

  it('a different quiz with no draft: the learner is told, and shown the new quiz', async () => {
    server.checkpoint = null;
    await mountShell();
    swapQuiz();
    await click(button('Continue'));
    await settle();
    expect(container.textContent).toContain(LAPSED);
    await openQuizB();
    expect(server.completed).toBe(0);
  });

  it('the quiz is replaced by a reading, noticed on return: the panel no longer hides it', async () => {
    await mountShell();
    replaceWithReading();
    await returnToTab();
    expect(container.textContent).not.toContain(PANEL);
    expect(button('Reset draft')).toBeDefined();
    expect(server.completed).toBe(0);
  });

  it.each(['panel', 'result'] as const)(
    'the quiz is replaced by a reading just before the click (%s): it is shown, not completed',
    async (view) => {
      server.checkpoint = null;
      await openWith(view);
      replaceWithReading();
      await click(button('Continue'));
      await settle();
      expect(server.completed).toBe(0);
      expect(server.openedNext).toBe(false);
      expect(container.textContent).not.toContain(PANEL);
      expect(container.textContent).toContain('New reading text.');
      expect(container.textContent).toContain(LAPSED);
    }
  );

  it('answering the new quiz when a check fails: the old pass stays away and they cannot leave', async () => {
    // Pass quiz A in this session, so the page also remembers that result.
    server.pass = null;
    server.draftVersion = server.version;
    server.attemptsUsed = 2;
    await mountShell();
    await click(button('Submit assessment'));
    await settle();
    expect(container.textContent).toContain('Assessment passed');
    swapQuiz();
    await returnToTab();
    vi.stubGlobal('confirm', () => true);
    await click(button('Reset draft'));
    await settle();
    await openQuizB();
    await click(
      Array.from(container.querySelectorAll('button, input, label')).find((el) =>
        /Below the dry standard/.test(el.textContent ?? '')
      )
    );
    expect(container.querySelectorAll('input[type=radio]:checked')).toHaveLength(1);
    server.failChecks = 99;
    await returnToTab();
    expect(container.textContent).not.toContain(PANEL);
    await click(button('Outline: next lesson'));
    await settle();
    expect(server.openedNext).toBe(false);
  });

  it('a check fails while the panel shows: the pass stays, and Continue works once back', async () => {
    await mountShell();
    server.failChecks = 1;
    await returnToTab();
    expect(container.textContent).toContain(PANEL);
    server.failChecks = 1;
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(0);
    expect(container.textContent).toContain('We could not check this lesson just now.');
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });
});

describe('the pass is still found when the page has to ask for it', () => {
  it('the quiz is edited just before Continue on the ordinary result: one click is enough', async () => {
    server.checkpoint = null;
    server.pass = { version: server.version };
    await mountShell();
    expect(container.textContent).toContain('Assessment passed');
    server.version = 'v3';
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });

  it('they passed in another tab and this draft is refused: the panel takes over', async () => {
    server.pass = null;
    server.checkpoint = null;
    server.attemptsUsed = 1;
    await mountShell();
    server.pass = { version: server.version };
    server.version = 'v3';
    await click(button('Outline: next lesson'));
    await settle();
    expect(server.openedNext).toBe(false);
    expect(container.textContent).toContain(PANEL);
  });

  it('they pass, then a check fails: they still have Continue', async () => {
    server.pass = null;
    server.draftVersion = server.version;
    server.attemptsUsed = 2;
    await mountShell();
    await click(button('Submit assessment'));
    await settle();
    server.failChecks = 1;
    await returnToTab();
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });
});

describe('messages do not outlive what they describe', () => {
  it('the notice about a changed lesson goes once the new quiz is passed', async () => {
    server.checkpoint = null;
    await mountShell();
    swapQuiz();
    await click(button('Continue'));
    await settle();
    expect(container.textContent).toContain(LAPSED);
    await click(button('Begin assessment'));
    await click(container.querySelectorAll('input[type=radio]')[0]);
    await click(button('Next question'));
    await click(container.querySelectorAll('input[type=radio]')[0]);
    await click(button('Submit assessment'));
    await settle();
    expect(container.textContent).toContain('Assessment passed');
    expect(container.textContent).not.toContain(LAPSED);
  });

  it('an attempt refused because the quiz was edited leaves no warning over the new quiz', async () => {
    server.pass = null;
    server.draftVersion = server.version;
    server.attemptsUsed = 1;
    await mountShell();
    server.version = 'v3';
    await click(button('Submit assessment'));
    await settle();
    expect(server.attempts).toBe(0);
    vi.stubGlobal('confirm', () => true);
    await click(button('Reset draft'));
    await settle();
    expect(container.textContent).not.toContain('do not submit again');
    await click(button('Begin assessment'));
    await click(container.querySelectorAll('input[type=radio]')[0]);
    await click(button('Next question'));
    await click(container.querySelectorAll('input[type=radio]')[0]);
    await click(button('Submit assessment'));
    await settle();
    expect(container.textContent).toContain('Assessment passed');
    expect(container.textContent).not.toContain('do not submit again');
  });
});

describe('every learner who sees the panel can use it', () => {
  it('in an onboarding course', async () => {
    server.onboarding = true;
    await mountShell();
    expect(container.textContent).toContain(PANEL);
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
  });

  it('on the last lesson, where it says that the lesson is complete', async () => {
    server.quizLast = true;
    await mountShell();
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(container.textContent).toContain('This lesson is complete.');
    expect(button('Continue')).toBeUndefined();
  });

  it('a slow check that ends after another learner signs in saves nothing', async () => {
    await mountShell();
    const real = globalThis.fetch;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const learner = new Headers(init?.headers).get('x-carsi-learner-id');
      const reply = await real(input, init);
      // The first learner's reply is slow, and is not cut off by the change of learner.
      if (learner === USER.id) await gate;
      return reply;
    });
    await click(button('Continue'));
    currentUser = OTHER_USER;
    const { LearnCourseShell } = await import('./LearnCourseShell');
    await act(async () => {
      root.render(createElement(LearnCourseShell, { slug: 'wrt' }));
    });
    await settle();
    release();
    await settle();
    expect(server.completed).toBe(0);
    expect(server.openedNext).toBe(false);
  });
});

describe('the ordinary result when only the lesson check is down', () => {
  it('Continue still completes the lesson', async () => {
    server.draftVersion = server.version;
    server.pass = { version: server.version };
    await mountShell();
    server.failChecks = 1;
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
  });
});

describe('completion is saved once', () => {
  it.each(['panel', 'result'])(
    'already complete (%s): Continue moves on without saving',
    async (view) => {
      server.lessonComplete = true;
      if (view === 'result') {
        server.draftVersion = server.version;
        server.pass = { version: server.version };
      }
      await mountShell();
      expect(container.textContent).toContain(
        view === 'panel' ? 'This lesson is complete.' : 'Assessment passed'
      );
      await click(button('Continue'));
      await settle();
      expect(server.completed).toBe(0);
      expect(server.openedNext).toBe(true);
    }
  );

  it('the save worked but the reply was lost: the error clears and Continue does not save twice', async () => {
    await mountShell();
    server.failNextSave = 'after';
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(container.textContent).not.toContain('Could not save your progress');
    await click(button('Continue'));
    await settle();
    expect(server.completed).toBe(1);
    expect(server.openedNext).toBe(true);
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
