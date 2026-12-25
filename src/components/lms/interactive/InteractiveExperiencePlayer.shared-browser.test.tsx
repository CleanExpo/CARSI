// @vitest-environment jsdom
/**
 * Scenario progress is completion evidence. Two learners can share one browser, one learner can
 * have two tabs open, and opening a lesson must never save anything by itself.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { InteractiveExperiencePlayer } from '@/components/lms/interactive/InteractiveExperiencePlayer';
import { WATER_DAMAGE_INTERACTIVE_PILOT as experience } from '@/lib/lms/interactive-experience-data';
import {
  readInteractiveProgress,
  storageKey,
  writeInteractiveProgress,
} from '@/lib/lms/interactive-progress';

const put = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({})));
const load = vi.hoisted(() => vi.fn(async (..._args: unknown[]): Promise<unknown> => ({})));
vi.mock('@/lib/lms/interactive-progress-client', () => ({
  fetchLessonInteractiveProgress: load,
  putLessonInteractiveProgress: put,
}));
vi.mock('@/components/lms/interactive/InteractiveActivityView', () => ({
  InteractiveActivityView: ({ onComplete }: { onComplete: (xp: number) => void }) => (
    <button onClick={() => onComplete(1)}>finish activity</button>
  ),
}));

const ids = experience.activities.map((a) => a.id);
const everything = { activityIndex: ids.length - 1, completedActivityIds: ids, earnedXp: 0 };
const keyFor = (learner?: string) => storageKey(experience.id, 'lesson-1', learner);
const stored = (learner: string) =>
  readInteractiveProgress(experience.id, 'lesson-1', experience, learner)?.completedActivityIds;

type Props = Partial<ComponentProps<typeof InteractiveExperiencePlayer>>;
const player = (learner: string, props: Props = {}) => (
  <InteractiveExperiencePlayer
    experience={experience}
    progressKey="lesson-1"
    syncLessonId="lesson-1"
    learnerUserId={learner}
    initialServerProgress={{}}
    {...props}
  />
);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const mastered = (n: number) => screen.getByText(`${n} of ${ids.length} activities mastered`);

beforeEach(() => {
  put.mockReset().mockResolvedValue({});
  load.mockReset().mockResolvedValue({});
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('does not pass a finished scenario to the next learner', async () => {
  writeInteractiveProgress(keyFor('learner-a'), everything);
  const aDone = vi.fn();
  const view = render(player('learner-a', { onAllComplete: aDone }));
  await settle();
  expect(aDone).toHaveBeenCalledTimes(1);

  const bDone = vi.fn();
  view.rerender(player('learner-b', { onAllComplete: bDone }));
  await settle();
  mastered(0);
  expect(bDone).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("hides the first learner's work while the second learner's progress is still loading", async () => {
  writeInteractiveProgress(keyFor('learner-a'), everything);
  const view = render(player('learner-a'));
  await settle();
  mastered(ids.length);
  load.mockReturnValue(new Promise(() => {}));
  view.rerender(player('learner-b', { initialServerProgress: undefined }));
  await settle();
  expect(screen.queryByText(/activities mastered/)).toBeNull();
  expect(screen.getByLabelText('Loading interactive experience')).toBeTruthy();
});

it('saves nothing when a lesson is only opened, however long it stays open', async () => {
  vi.useFakeTimers();
  writeInteractiveProgress(keyFor('learner-a'), everything);
  render(player('learner-a'));
  await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
  mastered(ids.length);
  screen.getByText(/progress saved on this device/);
  expect(put).not.toHaveBeenCalled();
});

it('saves a finished activity at once, with work finished in another tab', async () => {
  render(player('learner-a'));
  await settle();
  // Another tab finishes the second activity while this page is open.
  writeInteractiveProgress(keyFor('learner-a'), {
    activityIndex: 1,
    completedActivityIds: [ids[1]!],
    earnedXp: 0,
  });
  fireEvent.click(screen.getByText('finish activity'));
  expect(put).toHaveBeenCalledTimes(1);
  const [lesson, learner, id, snapshot] = put.mock.calls[0]!;
  expect([lesson, learner, id]).toEqual(['lesson-1', 'learner-a', experience.id]);
  const sent = (snapshot as typeof everything).completedActivityIds;
  expect([...sent].sort()).toEqual([ids[0]!, ids[1]!].sort());
  expect([...stored('learner-a')!].sort()).toEqual([...sent].sort());
  await settle();
});

it('restarts on this page only, and a later page update does not undo the restart', async () => {
  const server = { [experience.id]: everything };
  const view = render(player('learner-a', { initialServerProgress: server }));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  mastered(0);
  view.rerender(
    player('learner-a', {
      experience: structuredClone(experience),
      initialServerProgress: structuredClone(server),
    })
  );
  await settle();
  mastered(0);
  expect(put).not.toHaveBeenCalled();
});

it('keeps unsaved work in this browser when a restart cannot reach the account', async () => {
  put.mockRejectedValue(new Error('offline'));
  writeInteractiveProgress(keyFor('learner-a'), everything);
  render(player('learner-a'));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  await settle();
  mastered(0);
  expect(stored('learner-a')).toEqual(ids);
});

it('clears saved practice from this browser on a restart, and later saves leave it out', async () => {
  writeInteractiveProgress(keyFor('learner-a'), everything);
  render(player('learner-a', { initialServerProgress: { [experience.id]: everything } }));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  expect(put).not.toHaveBeenCalled();
  expect(stored('learner-a')).toEqual([]);
  fireEvent.click(screen.getByText('finish activity'));
  await settle();
  expect(stored('learner-a')).toEqual([ids[0]]);
});

it('leaves out earlier work once a restart has saved it', async () => {
  writeInteractiveProgress(keyFor('learner-a'), everything);
  render(player('learner-a'));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  await settle();
  expect(put).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('finish activity'));
  await settle();
  expect(stored('learner-a')).toEqual([ids[0]]);
});

it('keeps unsaved work through later saves when the restart could not be saved', async () => {
  put.mockRejectedValue(new Error('offline'));
  writeInteractiveProgress(keyFor('learner-a'), everything);
  render(player('learner-a'));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  await settle();
  fireEvent.click(screen.getByText('finish activity'));
  await settle();
  expect(stored('learner-a')).toEqual(ids);
});

it('keeps work another tab has not saved yet when this page restarts', async () => {
  put.mockRejectedValue(new Error('offline'));
  const first = { ...everything, activityIndex: 0, completedActivityIds: [ids[0]!] };
  render(player('learner-a', { initialServerProgress: { [experience.id]: first } }));
  await settle();
  writeInteractiveProgress(keyFor('learner-a'), everything);
  fireEvent.click(screen.getByText('Restart experience'));
  await settle();
  expect(stored('learner-a')).toEqual(ids);
});

it('clears the practice when there is no account to keep it', async () => {
  writeInteractiveProgress(keyFor(), everything);
  render(player('unused', { learnerUserId: undefined }));
  await settle();
  fireEvent.click(screen.getByText('Restart experience'));
  mastered(0);
  expect(
    readInteractiveProgress(experience.id, 'lesson-1', experience)?.completedActivityIds
  ).toEqual([]);
});

it('does not say work is saved when an older save finishes after a newer one failed', async () => {
  let finishOlder = () => {};
  put
    .mockImplementationOnce(() => new Promise((resolve) => (finishOlder = () => resolve({}))))
    .mockRejectedValueOnce(new Error('offline'));
  render(player('learner-a'));
  await settle();
  fireEvent.click(screen.getByText('finish activity'));
  fireEvent.click(screen.getByText('Restart experience'));
  await settle();
  finishOlder();
  await settle();
  expect(put).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/saved to your account/)).toBeNull();
});

it('explains older practice with no owner instead of counting it', async () => {
  writeInteractiveProgress(keyFor(), everything);
  render(player('learner-a'));
  await settle();
  mastered(0);
  screen.getByText(/does not show whose it was/);
  fireEvent.click(screen.getByText('finish activity'));
  expect(screen.queryByText(/does not show whose it was/)).toBeNull();
  await settle();
});
