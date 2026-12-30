// @vitest-environment jsdom
/**
 * Finishing a course, and recovering a pass whose reply was lost (browser journeys, 30/12/2026).
 *
 * 1. After the last lesson the learner stayed on the lesson page: the certificate address was
 *    worked out inside a React state updater and read before React had run it.
 * 2. When the reply to a passed quiz was lost, the page found the saved pass but still showed
 *    "Assessment result is not confirmed" in red beside it.
 * 3. The completion banner said "Assessment passed" on every course, including courses that
 *    have no assessment.
 *
 * The real shell, checkpoint controller, quiz player and banner run; only the network is faked.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'learner@example.test' };
const FIRST = '22222222-2222-4222-8222-222222222221';
const LAST = '22222222-2222-4222-8222-222222222222';
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const Q1 = '44444444-4444-4444-8444-444444444444';

const nav = vi.hoisted(() => ({ push: vi.fn(), lesson: '' }));
const share = vi.hoisted(() => ({ drafts: [] as unknown[] }));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: USER, loading: false, refreshUser: vi.fn(async () => {}) }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: nav.push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(`lesson=${nav.lesson}`),
}));
vi.mock('@/lib/api/client', () => {
  class ApiClientError extends Error {}
  return {
    ApiClientError,
    apiClient: {
      get: vi.fn(async (url: string) => {
        if (url.endsWith('/curriculum')) {
          await server.curriculumHeld;
          return curriculumResponse();
        }
        return [];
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
vi.mock('@/components/lms/ProgressSharePrompt', () => ({
  ProgressSharePrompt: ({ draft }: { draft: unknown }) => {
    if (draft) share.drafts.push(draft);
    return null;
  },
}));

/** The stateful fake server. */
let server: {
  type: 'text' | 'quiz';
  completed: Set<string>;
  /** What the server decides once every lesson is done (a practical can still be outstanding). */
  grantsCompletion: boolean;
  assessmentPassed: boolean;
  curriculumFails: boolean;
  /** When set, the curriculum reply waits for it: a slow connection. */
  curriculumHeld: Promise<void> | null;
  /** The reply to the attempt is lost; whether the attempt itself was saved as a pass. */
  savedPass: boolean;
  passVisible: boolean;
  progressFails: boolean;
  attempted: boolean;
  /** The last saved draft per lesson, with its revision, as the real checkpoint route keeps it. */
  drafts: Record<string, { revision: number; position: unknown; answers: unknown }>;
};

function curriculumResponse() {
  if (server.curriculumFails) throw new Error('offline');
  const allDone = [FIRST, LAST].every((id) => server.completed.has(id));
  return {
    course: { id: 'course-1', title: 'Water Damage Restoration', slug: 'wrt', thumbnail_url: null },
    enrollment_id: 'enrol-1',
    course_completed: allDone && server.grantsCompletion,
    assessment_passed: allDone && server.assessmentPassed,
    modules: [
      {
        id: 'module-1',
        title: 'Module 1',
        order_index: 0,
        lessons: [FIRST, LAST].map((id, order_index) => ({
          id,
          title: `Lesson ${order_index + 1}`,
          order_index,
          content_type: id === LAST ? server.type : 'text',
          is_preview: false,
          completed: server.completed.has(id),
        })),
      },
    ],
    resume_lesson_id: null,
  };
}

function checkpointResponse(lessonId: string) {
  const type = lessonId === LAST ? server.type : 'text';
  const saved = server.drafts[lessonId];
  return {
    content: {
      lesson: {
        id: lessonId,
        title: lessonId === FIRST ? 'Lesson 1' : 'Lesson 2',
        content_type: type,
        content_body: type === 'text' ? '<p>Read this.</p>' : null,
        drive_file_id: null,
        duration_minutes: null,
        is_preview: false,
        order_index: 0,
        course_id: 'course-1',
      },
      resources: [],
      course: { id: 'course-1', slug: 'wrt', title: 'Water Damage Restoration' },
      quiz:
        type === 'quiz'
          ? {
              id: QUIZ_ID,
              title: 'Knowledge check',
              pass_percentage: 80,
              time_limit_minutes: null,
              attempts_allowed: 3,
              attempts_used: 0,
              questions: [
                {
                  id: Q1,
                  question_text: 'What comes first on site?',
                  question_type: 'single_choice',
                  options: [{ text: 'Safety assessment' }, { text: 'Start drying' }],
                  order_index: 0,
                  points: 1,
                },
              ],
            }
          : null,
    },
    contentVersion: 'v1',
    revision: saved?.revision ?? 0,
    stale: false,
    checkpoint: saved ? { version: 1, contentVersion: 'v1', ...saved } : null,
    passedAttempt:
      type === 'quiz' && server.attempted && server.savedPass && server.passVisible
        ? { id: 'attempt-1', scorePercent: 100, passed: true, versionVerified: true }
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
  const lessonId = url.includes(LAST) ? LAST : FIRST;
  if (url.endsWith('/checkpoint')) {
    if (init?.body) {
      const { position, answers } = JSON.parse(String(init.body));
      const revision = (server.drafts[lessonId]?.revision ?? 0) + 1;
      server.drafts[lessonId] = { revision, position, answers };
    }
    return json(checkpointResponse(lessonId));
  }
  if (url.endsWith('/attempt')) {
    server.attempted = true;
    throw new TypeError('network connection lost');
  }
  if (url.endsWith('/progress')) {
    if (server.progressFails) return json({ detail: 'Could not save this lesson.' }, 500);
    server.completed.add(lessonId);
    return json({ ok: true });
  }
  throw new Error(`unexpected fetch ${url}`);
}

let container: HTMLDivElement;
let root: Root;

async function settle() {
  for (let i = 0; i < 12; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}
async function mountShell(lesson: string) {
  nav.lesson = lesson;
  const { LearnCourseShell } = await import('./LearnCourseShell');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(LearnCourseShell, { slug: 'wrt' }));
  });
  await settle();
}
function button(label: RegExp) {
  const found = [...container.querySelectorAll('button')].find((b) =>
    label.test(b.textContent?.trim() ?? '')
  );
  if (!found) throw new Error(`no button ${label} in: ${container.textContent}`);
  return found;
}
async function click(el: HTMLElement) {
  await act(async () => el.click());
  await settle();
}
async function submitQuizAndLoseReply() {
  await mountShell(LAST);
  await click(button(/^Begin assessment$/));
  await click(container.querySelector<HTMLInputElement>(`input[name="${Q1}"][value="0"]`)!);
  await click(button(/^Submit assessment$/));
}

beforeEach(() => {
  server = {
    type: 'text',
    completed: new Set(),
    grantsCompletion: true,
    assessmentPassed: false,
    curriculumFails: false,
    curriculumHeld: null,
    savedPass: false,
    passVisible: true,
    progressFails: false,
    attempted: false,
    drafts: {},
  };
  nav.push.mockReset();
  share.drafts.length = 0;
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('finishing the last lesson', () => {
  it('opens the certificate', async () => {
    server.completed.add(FIRST);
    await mountShell(LAST);
    await click(button(/^Mark/));
    expect(nav.push).toHaveBeenCalledExactlyOnceWith(
      '/dashboard/credentials/enrol-1?completed=1&course=wrt'
    );
  });

  it('stays on the lesson when the server has not completed the course', async () => {
    // e.g. a practical assessment is still being marked: the certificate page would be a 404.
    server.completed.add(FIRST);
    server.grantsCompletion = false;
    await mountShell(LAST);
    await click(button(/^Mark/));
    expect(server.completed.has(LAST)).toBe(true);
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('keeps the page and the completed lesson when the completion check fails', async () => {
    server.completed.add(FIRST);
    await mountShell(LAST);
    server.curriculumFails = true;
    await click(button(/^Mark/));
    expect(nav.push).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Course completed');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('does not pull back a learner who left while the completion check was running', async () => {
    server.completed.add(FIRST);
    await mountShell(LAST);
    let release = () => {};
    server.curriculumHeld = new Promise((resolve) => (release = resolve));
    await click(button(/^Mark/));
    act(() => root.unmount());
    release();
    await settle();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('lets the learner open the certificate link while that check is running', async () => {
    server.completed.add(FIRST);
    await mountShell(LAST);
    let release = () => {};
    server.curriculumHeld = new Promise((resolve) => (release = resolve));
    await click(button(/^Mark/));
    const link = [...container.querySelectorAll('a')].find(
      (a) => a.textContent === 'View certificate'
    );
    await click(link!);
    expect(nav.push).toHaveBeenCalledWith(
      '/dashboard/credentials/enrol-1?completed=1&course=wrt'
    );
    release();
    await settle();
  });

  it('does not open a certificate, or interrupt with a share prompt, mid-course', async () => {
    await mountShell(FIRST);
    await click(button(/^Mark/));
    expect(server.completed.has(FIRST)).toBe(true);
    expect(nav.push).not.toHaveBeenCalled();
    expect(share.drafts).toEqual([]);
  });
});

describe('the completion banner', () => {
  it('does not claim an assessment on a course without a passed one', async () => {
    server.completed = new Set([FIRST, LAST]);
    await mountShell(LAST);
    expect(container.textContent).toContain('Course completed');
    expect(container.textContent).not.toContain('Assessment passed');
  });

  it('says the assessment is passed when the server says so', async () => {
    server.completed = new Set([FIRST, LAST]);
    server.assessmentPassed = true;
    await mountShell(LAST);
    expect(container.textContent).toContain('Assessment passed');
  });
});

describe('a quiz result whose reply was lost', () => {
  it('shows no leftover warning once the saved pass is found', async () => {
    server.type = 'quiz';
    server.savedPass = true;
    await submitQuizAndLoseReply();
    expect(container.textContent).toContain('Assessment passed');
    expect(container.textContent).not.toContain('not confirmed');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('warns while no pass is found, then clears after "Check saved result" finds it', async () => {
    server.type = 'quiz';
    server.savedPass = true;
    server.passVisible = false;
    await submitQuizAndLoseReply();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Assessment result unknown'
    );
    server.passVisible = true;
    await click(button(/^Check saved result$/));
    expect(container.textContent).toContain('Assessment passed');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('still shows a real error saving the passed lesson', async () => {
    server.type = 'quiz';
    server.savedPass = true;
    await submitQuizAndLoseReply();
    server.progressFails = true;
    await click(button(/^Continue/));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not save this lesson.'
    );
  });
});
