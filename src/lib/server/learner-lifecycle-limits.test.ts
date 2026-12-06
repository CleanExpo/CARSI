import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS,
  DEFAULT_LEARNER_LIFECYCLE_PER_RUN_CAP,
  getLearnerLifecycleRunLimits,
  isEnrollmentWithinNudgeMaxAge,
} from '@/lib/server/learner-lifecycle-limits';

describe('learner-lifecycle-limits', () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it('defaults max enrollment age and per-run cap', () => {
    delete process.env.CARSI_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS;
    delete process.env.CARSI_LEARNER_LIFECYCLE_PER_RUN_CAP;
    expect(getLearnerLifecycleRunLimits()).toEqual({
      maxEnrollmentDays: DEFAULT_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS,
      perRunCap: DEFAULT_LEARNER_LIFECYCLE_PER_RUN_CAP,
    });
  });

  it('parses env overrides', () => {
    process.env.CARSI_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS = '90';
    process.env.CARSI_LEARNER_LIFECYCLE_PER_RUN_CAP = '25';
    expect(getLearnerLifecycleRunLimits()).toEqual({ maxEnrollmentDays: 90, perRunCap: 25 });
  });

  it('rejects enrollment older than max age', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const enrolled = new Date('2026-01-01T00:00:00.000Z');
    expect(isEnrollmentWithinNudgeMaxAge(enrolled, now, 120)).toBe(false);
    expect(isEnrollmentWithinNudgeMaxAge(enrolled, now, 200)).toBe(true);
  });
});