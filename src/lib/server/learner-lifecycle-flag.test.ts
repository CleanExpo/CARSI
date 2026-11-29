import { afterEach, describe, expect, it } from 'vitest';

import {
  isLearnerLifecycleEmailsEnabled,
  isLearnerLifecycleNudgesEnabled,
} from '@/lib/server/learner-lifecycle-flag';

describe('learner-lifecycle-flag', () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it('nudges are on unless explicitly disabled', () => {
    delete process.env.CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED;
    expect(isLearnerLifecycleNudgesEnabled()).toBe(true);
    process.env.CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED = 'false';
    expect(isLearnerLifecycleNudgesEnabled()).toBe(false);
  });

  it('emails require exact true and nudges on', () => {
    process.env.CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED = 'true';
    delete process.env.CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED;
    expect(isLearnerLifecycleEmailsEnabled()).toBe(false);
    process.env.CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED = 'true';
    expect(isLearnerLifecycleEmailsEnabled()).toBe(true);
    process.env.CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED = 'false';
    expect(isLearnerLifecycleEmailsEnabled()).toBe(false);
  });
});
