'use client';

import { CheckCircle2, Circle, Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { InteractiveActivityView } from '@/components/lms/interactive/InteractiveActivityView';
import type { InteractiveExperience } from '@/lib/lms/interactive-experience-types';
import {
  canOpenActivityIndex,
  hasUnownedInteractiveProgress,
  maxXpForExperience,
  nextActivityIndex,
  normalizeInteractiveProgress,
  readInteractiveProgress,
  storageKey,
  writeInteractiveProgress,
  type InteractiveProgressSnapshot,
} from '@/lib/lms/interactive-progress';
import {
  fetchLessonInteractiveProgress,
  putLessonInteractiveProgress,
} from '@/lib/lms/interactive-progress-client';
import {
  mergeInteractiveSnapshots,
  type InteractiveProgressDocument,
} from '@/lib/lms/interactive-progress-store';
import { interactiveExperienceAnchorId } from '@/lib/lms/interactive-player-anchor';
import { cn } from '@/lib/utils';

type SyncStatus = 'idle' | 'loading' | 'synced' | 'syncing' | 'offline' | 'error';

interface InteractiveExperiencePlayerProps {
  experience: InteractiveExperience;
  /** Lesson id or `demo` for the public walkthrough. */
  progressKey?: string;
  /** When set with a real progress key, syncs progress to the LMS API. */
  syncLessonId?: string;
  learnerUserId?: string;
  /** Optional server snapshot from lesson GET (avoids an extra round trip). */
  initialServerProgress?: InteractiveProgressDocument;
  label?: string;
  enterprise?: boolean;
  lessonCompleted?: boolean;
  /** The lesson can be marked complete without this practice. */
  optional?: boolean;
  onAllComplete?: () => void;
  /** Wider marketing layout on public demo pages. */
  layout?: 'default' | 'immersive';
}

/** Starts afresh for each learner, lesson and scenario, so no answers carry across. */
export function InteractiveExperiencePlayer(props: InteractiveExperiencePlayerProps) {
  const { experience, progressKey = 'demo', learnerUserId } = props;
  return (
    <ExperiencePlayer key={storageKey(experience.id, progressKey, learnerUserId)} {...props} />
  );
}

function ExperiencePlayer({
  experience,
  progressKey = 'demo',
  syncLessonId,
  learnerUserId,
  initialServerProgress,
  label,
  enterprise,
  lessonCompleted,
  optional = false,
  onAllComplete,
  layout = 'default',
}: InteractiveExperiencePlayerProps) {
  const immersive = layout === 'immersive';
  const key = storageKey(experience.id, progressKey, learnerUserId);
  const maxXp = maxXpForExperience(experience);
  const completionBannerRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const [snapshot, setSnapshot] = useState<InteractiveProgressSnapshot>(() =>
    normalizeInteractiveProgress(experience, null)
  );
  const [hydrated, setHydrated] = useState(false);
  const [completionNotified, setCompletionNotified] = useState(false);
  const [restarts, setRestarts] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [unownedPractice, setUnownedPractice] = useState(false);
  const latestSave = useRef(0);
  /** Activities known to be on the learner's account, so this browser need not keep them. */
  const onAccount = useRef(new Set<string>());
  const restarted = useRef(false);

  // The page passes new copies of these whenever the lesson saves a reading position. Loading
  // again then would undo a restart, so progress is loaded once for each learner and lesson.
  const [opened] = useState({ experience, initialServerProgress });

  const serverSyncEnabled = Boolean(syncLessonId && progressKey !== 'demo' && learnerUserId);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const { experience, initialServerProgress } = opened;
      const local = readInteractiveProgress(experience.id, progressKey, experience, learnerUserId);
      let merged = local ?? normalizeInteractiveProgress(experience, null);

      if (serverSyncEnabled && syncLessonId && learnerUserId) {
        setSyncStatus('loading');
        try {
          const doc =
            initialServerProgress ??
            (await fetchLessonInteractiveProgress(syncLessonId, learnerUserId));
          const serverSnap = doc[experience.id] ?? null;
          merged = mergeInteractiveSnapshots(experience, local, serverSnap);
          for (const id of serverSnap?.completedActivityIds ?? []) onAccount.current.add(id);
          const allSaved = merged.completedActivityIds.every((id) => onAccount.current.has(id));
          if (!cancelled) setSyncStatus(allSaved ? 'synced' : 'offline');
        } catch {
          if (!cancelled) setSyncStatus('offline');
        }
      }

      if (cancelled) return;
      setSnapshot(merged);
      setUnownedPractice(
        Boolean(learnerUserId) &&
          merged.completedActivityIds.length === 0 &&
          hasUnownedInteractiveProgress(experience.id, progressKey)
      );
      setHydrated(true);
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [opened, progressKey, serverSyncEnabled, syncLessonId, learnerUserId]);

  /**
   * Keeps a change the learner just made. Opening a lesson never saves anything, and the server
   * only adds to its record, so an older copy of this page cannot undo finished work. After a
   * restart, work already on the account is left out, so it does not come back in this browser.
   */
  const save = useCallback(
    (next: InteractiveProgressSnapshot) => {
      const stored = readInteractiveProgress(experience.id, progressKey, experience, learnerUserId);
      const earlier =
        stored && restarted.current
          ? {
              ...stored,
              completedActivityIds: stored.completedActivityIds.filter(
                (id) => !onAccount.current.has(id)
              ),
            }
          : stored;
      const kept = normalizeInteractiveProgress(experience, {
        ...mergeInteractiveSnapshots(experience, earlier, next),
        activityIndex: next.activityIndex,
      });
      writeInteractiveProgress(key, kept);
      if (!serverSyncEnabled || !syncLessonId || !learnerUserId) return;
      // Saves can overlap. Only the newest one says whether the work has reached the account.
      const thisSave = ++latestSave.current;
      const report = (status: SyncStatus) => {
        if (latestSave.current === thisSave) setSyncStatus(status);
      };
      setSyncStatus('syncing');
      void putLessonInteractiveProgress(syncLessonId, learnerUserId, experience.id, kept)
        .then(() => {
          for (const id of kept.completedActivityIds) onAccount.current.add(id);
          report('synced');
        })
        .catch(() => report('error'));
    },
    [experience, key, learnerUserId, progressKey, serverSyncEnabled, syncLessonId]
  );

  const activity = experience.activities[snapshot.activityIndex];
  const allDone = snapshot.completedActivityIds.length >= experience.activities.length;
  const activitiesDone = snapshot.completedActivityIds.length;

  useEffect(() => {
    if (!allDone || completionNotified) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot completion latch; behaviour-preserving, came in with the interactive pilot (5593ab7e)
    setCompletionNotified(true);
    onAllComplete?.();
    completionBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [allDone, completionNotified, onAllComplete]);

  const announce = useCallback((message: string) => {
    setToast(message);
    if (liveRef.current) liveRef.current.textContent = message;
  }, []);

  const completeActivity = useCallback(
    (activityId: string, xp: number) => {
      if (snapshot.completedActivityIds.includes(activityId)) return;
      const next = normalizeInteractiveProgress(experience, {
        ...snapshot,
        completedActivityIds: [...snapshot.completedActivityIds, activityId],
      });
      setSnapshot(next);
      setUnownedPractice(false);
      save(next);
      const title = experience.activities.find((a) => a.id === activityId)?.title ?? 'Activity';
      announce(`${title} complete. +${xp} XP.`);
    },
    [announce, experience, save, snapshot]
  );

  const openActivity = (index: number) => {
    const next = { ...snapshot, activityIndex: index };
    setSnapshot(next);
    save(next);
  };

  const selectActivity = (index: number) => {
    if (!canOpenActivityIndex(index, snapshot.completedActivityIds, experience)) return;
    openActivity(index);
  };

  const goToNextOpen = () => {
    const next = nextActivityIndex(experience, snapshot.completedActivityIds);
    if (next !== null) openActivity(next);
  };

  /**
   * Starts the practice again. Finished work stays on a signed-in learner's account. This browser
   * keeps only work that has not reached the account yet, as it may be the only record of it.
   */
  const reset = () => {
    const empty = normalizeInteractiveProgress(experience, null);
    if (serverSyncEnabled) {
      const stored = readInteractiveProgress(experience.id, progressKey, experience, learnerUserId);
      const work = mergeInteractiveSnapshots(experience, stored, snapshot);
      if (work.completedActivityIds.every((id) => onAccount.current.has(id))) {
        writeInteractiveProgress(key, empty);
      } else {
        save(work);
      }
      restarted.current = true;
    } else {
      writeInteractiveProgress(key, empty);
    }
    setSnapshot(empty);
    setRestarts((n) => n + 1);
    setCompletionNotified(false);
    announce(
      serverSyncEnabled
        ? 'Experience restarted. Your saved progress is kept.'
        : 'Experience restarted.'
    );
  };

  if (!hydrated) {
    return (
      <section
        id={interactiveExperienceAnchorId(experience.id)}
        aria-busy="true"
        aria-label="Loading interactive experience"
        className={cn(
          'scroll-mt-24 rounded-xl border p-5 sm:p-6',
          enterprise ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50'
        )}
      >
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 h-8 w-3/4 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 h-32 animate-pulse rounded-lg bg-slate-100" />
      </section>
    );
  }

  if (!activity) return null;

  const progressPct = maxXp > 0 ? Math.round((snapshot.earnedXp / maxXp) * 100) : 0;
  const nextIndex = nextActivityIndex(experience, snapshot.completedActivityIds);
  const currentDone = snapshot.completedActivityIds.includes(activity.id);

  return (
    <section
      id={interactiveExperienceAnchorId(experience.id)}
      aria-label={label ?? experience.title}
      className={cn(
        'scroll-mt-24 rounded-xl border',
        immersive ? 'p-6 sm:p-8 lg:p-9' : 'p-5 sm:p-6',
        enterprise
          ? 'border-slate-200 bg-white shadow-sm'
          : immersive
            ? 'border-slate-200/90 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.18)]'
            : 'border-[#2490ed]/25 bg-gradient-to-b from-[#f4f9ff] to-white'
      )}
    >
      <p ref={liveRef} className="sr-only" aria-live="polite" />
      {toast ? (
        <p className="mb-2 text-xs font-medium text-emerald-800" role="status">
          {toast}
        </p>
      ) : null}

      <header className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
          {label ?? 'Interactive experience'}
        </p>
        <h2
          className={cn(
            'font-bold text-slate-900',
            immersive ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
          )}
        >
          {experience.title}
        </h2>
        {experience.subtitle ? (
          <p className="text-sm text-slate-600">{experience.subtitle}</p>
        ) : null}
        {optional ? (
          <p className="text-sm font-medium text-slate-700">
            Optional. You can mark this lesson complete without it.
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-slate-500">{experience.disclaimer}</p>
      </header>

      {unownedPractice ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          This browser has earlier practice for this activity, but it does not show whose it was.
          Please work through the activity again so it counts for you.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-700">
        <span className="font-semibold text-[#146fc2]">
          {snapshot.earnedXp} / {maxXp} XP
        </span>
        <div className="h-2 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-[#146fc2] transition-[width]"
            style={{ width: `${progressPct}%` }}
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Experience progress"
          />
        </div>
        <span className="text-xs text-slate-500">
          {activitiesDone} of {experience.activities.length} activities mastered
        </span>
        {serverSyncEnabled ? (
          <span className="text-[11px] font-medium text-slate-500" role="status">
            {syncStatus === 'syncing' || syncStatus === 'loading'
              ? 'Saving progress…'
              : syncStatus === 'synced'
                ? 'Progress saved to your account'
                : syncStatus === 'offline'
                  ? 'Offline — progress saved on this device'
                  : syncStatus === 'error'
                    ? 'Could not sync — will retry'
                    : null}
          </span>
        ) : null}
      </div>

      <nav
        aria-label="Activities"
        className={cn(
          'mt-4 gap-2 pb-1',
          immersive ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'flex overflow-x-auto'
        )}
      >
        {experience.activities.map((a, i) => {
          const done = snapshot.completedActivityIds.includes(a.id);
          const active = i === snapshot.activityIndex;
          const locked = !canOpenActivityIndex(i, snapshot.completedActivityIds, experience);
          return (
            <button
              key={a.id}
              type="button"
              disabled={locked}
              onClick={() => selectActivity(i)}
              className={cn(
                'flex items-center gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-medium',
                immersive ? 'min-h-[2.75rem]' : 'shrink-0 rounded-full py-1',
                active
                  ? 'border-[#146fc2] bg-[#146fc2]/10 text-[#146fc2]'
                  : 'border-slate-200 bg-white text-slate-600',
                locked && 'cursor-not-allowed opacity-50'
              )}
            >
              {locked ? (
                <Lock className="h-3.5 w-3.5" aria-hidden />
              ) : done ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
              ) : (
                <Circle className="h-3.5 w-3.5 opacity-40" aria-hidden />
              )}
              <span className={cn(immersive ? 'line-clamp-2' : 'max-w-[10rem] truncate')}>
                {a.title}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900">{activity.title}</h3>
        <div className="mt-3">
          <InteractiveActivityView
            key={`${activity.id}-${restarts}`}
            activity={activity}
            mastered={currentDone}
            onComplete={(xp) => completeActivity(activity.id, xp)}
          />
        </div>
        {currentDone && nextIndex !== null ? (
          <button
            type="button"
            onClick={goToNextOpen}
            className="mt-4 w-full rounded-lg bg-[#146fc2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#125da3] sm:w-auto"
          >
            Continue to next activity
          </button>
        ) : null}
      </div>

      <div ref={completionBannerRef}>
        {allDone ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
            <p className="font-semibold">All activities mastered</p>
            <p className="mt-1">
              {lessonCompleted
                ? 'You have finished this lesson and the interactive practice. Continue to the next lesson when ready.'
                : optional
                  ? 'Good work. Use Mark lesson complete below when you are ready to move on.'
                  : 'You have practised hazard-led investigation end to end. Use Mark lesson complete below to record progress and continue the course.'}
            </p>
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={reset}
        className="mt-4 text-xs font-semibold text-[#146fc2] hover:underline"
      >
        Restart experience
      </button>
    </section>
  );
}
