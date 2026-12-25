import type { InteractiveExperience } from '@/lib/lms/interactive-experience-types';

const LEARNER_PREFIX = 'carsi-interactive:v3:';
const STORAGE_PREFIX = 'carsi-interactive:v2:';
const LEGACY_PREFIX = 'carsi-interactive:v1:';

export interface InteractiveProgressSnapshot {
  activityIndex: number;
  completedActivityIds: string[];
  earnedXp: number;
}

/**
 * Where this browser keeps a scenario's progress. A signed-in learner's progress is kept under
 * their own id, so two people sharing one browser never see, or save, each other's answers.
 * Public demos have no learner and keep the older key.
 */
export function storageKey(experienceId: string, lessonKey: string, learnerId?: string): string {
  if (learnerId) return `${LEARNER_PREFIX}${learnerId}:${experienceId}:${lessonKey}`;
  return `${STORAGE_PREFIX}${experienceId}:${lessonKey}`;
}

function legacyStorageKey(experienceId: string, lessonKey: string): string {
  return `${LEGACY_PREFIX}${experienceId}:${lessonKey}`;
}

function tryParseSnapshot(raw: string | null): InteractiveProgressSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as InteractiveProgressSnapshot;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.completedActivityIds) ||
      typeof parsed.activityIndex !== 'number' ||
      typeof parsed.earnedXp !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Recompute XP from completed activities only and clamp navigation to the learning path.
 */
export function normalizeInteractiveProgress(
  experience: InteractiveExperience,
  raw: InteractiveProgressSnapshot | null
): InteractiveProgressSnapshot {
  const validIds = new Set(experience.activities.map((a) => a.id));
  const completedActivityIds = [...new Set(raw?.completedActivityIds.filter((id) => validIds.has(id)) ?? [])];
  const earnedXp = experience.activities
    .filter((a) => completedActivityIds.includes(a.id))
    .reduce((sum, a) => sum + a.xp, 0);

  const firstIncomplete = experience.activities.findIndex((a) => !completedActivityIds.includes(a.id));
  const allDone = firstIncomplete === -1;

  let activityIndex = raw?.activityIndex ?? 0;
  if (!Number.isFinite(activityIndex) || activityIndex < 0) activityIndex = 0;
  if (activityIndex >= experience.activities.length) activityIndex = experience.activities.length - 1;

  if (allDone) {
    activityIndex = experience.activities.length - 1;
  } else if (!canOpenActivityIndex(activityIndex, completedActivityIds, experience)) {
    activityIndex = firstIncomplete;
  }

  return { activityIndex, completedActivityIds, earnedXp };
}

export function canOpenActivityIndex(
  index: number,
  completedActivityIds: string[],
  experience: InteractiveExperience
): boolean {
  if (index < 0 || index >= experience.activities.length) return false;
  for (let i = 0; i < index; i++) {
    if (!completedActivityIds.includes(experience.activities[i]!.id)) return false;
  }
  return true;
}

export function readInteractiveProgress(
  experienceId: string,
  lessonKey: string,
  experience: InteractiveExperience,
  learnerId?: string
): InteractiveProgressSnapshot | null {
  if (typeof window === 'undefined') return null;
  const key = storageKey(experienceId, lessonKey, learnerId);
  const legacy = legacyStorageKey(experienceId, lessonKey);
  let migrated: InteractiveProgressSnapshot | null;
  try {
    // Reading `window.localStorage` itself throws when the browser blocks site data.
    const raw = tryParseSnapshot(window.localStorage.getItem(key));
    // Older entries do not say whose they are, so a signed-in learner never inherits one.
    migrated =
      raw ?? (learnerId ? null : tryParseSnapshot(window.localStorage.getItem(legacy)));
  } catch {
    return null;
  }
  if (!migrated) return null;
  const normalized = normalizeInteractiveProgress(experience, migrated);
  try {
    window.localStorage.setItem(key, JSON.stringify(normalized));
  } catch {
    /* ignore */
  }
  return normalized;
}

/**
 * True when this browser holds practice from before progress was kept per learner. It does not
 * say whose it was, so it is never used for a signed-in learner; the page explains why instead.
 */
export function hasUnownedInteractiveProgress(experienceId: string, lessonKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return [storageKey(experienceId, lessonKey), legacyStorageKey(experienceId, lessonKey)].some(
      (key) =>
        (tryParseSnapshot(window.localStorage.getItem(key))?.completedActivityIds.length ?? 0) > 0
    );
  } catch {
    return false;
  }
}

export function writeInteractiveProgress(key: string, snapshot: InteractiveProgressSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    /* quota or private mode */
  }
}

export function maxXpForExperience(experience: InteractiveExperience): number {
  return experience.activities.reduce((sum, a) => sum + a.xp, 0);
}

export function nextActivityIndex(
  experience: InteractiveExperience,
  completedActivityIds: string[]
): number | null {
  const idx = experience.activities.findIndex((a) => !completedActivityIds.includes(a.id));
  return idx === -1 ? null : idx;
}