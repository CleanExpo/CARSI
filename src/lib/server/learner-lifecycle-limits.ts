/**
 * Caps for learner lifecycle cron (Phill UNI-3476, 29 Nov 2026): max enrollment age
 * and per-run dispatch limit before re-enabling the daily GitHub workflow.
 */

import { daysSince } from '@/lib/lms/learner-lifecycle';

export const DEFAULT_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS = 120;
export const DEFAULT_LEARNER_LIFECYCLE_PER_RUN_CAP = 50;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getLearnerLifecycleRunLimits(): {
  maxEnrollmentDays: number;
  perRunCap: number;
} {
  return {
    maxEnrollmentDays: parsePositiveInt(
      process.env.CARSI_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS,
      DEFAULT_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS,
    ),
    perRunCap: parsePositiveInt(
      process.env.CARSI_LEARNER_LIFECYCLE_PER_RUN_CAP,
      DEFAULT_LEARNER_LIFECYCLE_PER_RUN_CAP,
    ),
  };
}

export function isEnrollmentWithinNudgeMaxAge(
  enrolledAt: Date,
  now: Date,
  maxEnrollmentDays: number,
): boolean {
  return daysSince(enrolledAt, now) <= maxEnrollmentDays;
}