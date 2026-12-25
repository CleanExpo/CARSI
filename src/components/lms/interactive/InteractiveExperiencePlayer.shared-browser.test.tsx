// @vitest-environment jsdom
/**
 * Two learners on one browser: the second must start with nothing, and nothing the first learner
 * did may be saved to the second learner's record, where it would count as completion evidence.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { InteractiveExperiencePlayer } from '@/components/lms/interactive/InteractiveExperiencePlayer';
import { WATER_DAMAGE_INTERACTIVE_PILOT as experience } from '@/lib/lms/interactive-experience-data';
import { storageKey, writeInteractiveProgress } from '@/lib/lms/interactive-progress';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const put = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({})));
vi.mock('@/lib/lms/interactive-progress-client', () => ({
  fetchLessonInteractiveProgress: vi.fn(async () => ({})),
  putLessonInteractiveProgress: put,
}));

const everything = {
  activityIndex: experience.activities.length - 1,
  completedActivityIds: experience.activities.map((a) => a.id),
  earnedXp: 0,
};
const noServerProgress = {};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  put.mockClear();
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  container = document.createElement('div');
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

async function show(learner: string, onAllComplete: () => void) {
  await act(async () => {
    root.render(
      <InteractiveExperiencePlayer
        experience={experience}
        progressKey="lesson-1"
        syncLessonId="lesson-1"
        learnerUserId={learner}
        initialServerProgress={noServerProgress}
        onAllComplete={onAllComplete}
      />
    );
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
}

it('does not pass a finished scenario to the next learner', async () => {
  writeInteractiveProgress(storageKey(experience.id, 'lesson-1', 'learner-a'), everything);

  const aDone = vi.fn();
  await show('learner-a', aDone);
  expect(aDone).toHaveBeenCalledTimes(1);
  expect(put).toHaveBeenLastCalledWith(
    'lesson-1',
    'learner-a',
    experience.id,
    expect.objectContaining({ completedActivityIds: everything.completedActivityIds })
  );

  put.mockClear();
  const bDone = vi.fn();
  await show('learner-b', bDone);
  expect(bDone).not.toHaveBeenCalled();
  for (const [, learner, , snapshot] of put.mock.calls) {
    expect(learner).toBe('learner-b');
    expect(snapshot).toMatchObject({ completedActivityIds: [] });
  }
  expect(
    JSON.parse(window.localStorage.getItem(storageKey(experience.id, 'lesson-1', 'learner-b'))!)
  ).toMatchObject({ completedActivityIds: [] });
});
