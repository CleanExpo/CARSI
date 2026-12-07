import { describe, expect, it } from 'vitest';

import {
  allowLifecycleEmail,
  completeDedupeKey,
  completionCertificateApiPath,
  courseIsPublishedForNudge,
  enrollmentHasStarted,
  isNotStartedDue,
  isStalledDue,
  lifecycleNotificationContent,
  notStartedDedupeKey,
  stalledDedupeKey,
} from '@/lib/lms/learner-lifecycle';

describe('learner-lifecycle', () => {
  const t0 = new Date('2026-01-01T00:00:00.000Z');

  it('not started is due after 48h', () => {
    expect(isNotStartedDue(t0, new Date('2026-01-02T23:00:00.000Z'))).toBe(false);
    expect(isNotStartedDue(t0, new Date('2026-01-03T01:00:00.000Z'))).toBe(true);
  });

  it('stall is due after 7 idle days', () => {
    const last = new Date('2026-01-01T00:00:00.000Z');
    expect(isStalledDue(last, new Date('2026-01-07T23:00:00.000Z'))).toBe(false);
    expect(isStalledDue(last, new Date('2026-01-08T00:00:00.000Z'))).toBe(true);
  });

  it('dedupe keys are stable', () => {
    expect(notStartedDedupeKey('e1')).toBe('learner:not_started:e1');
    expect(completeDedupeKey('e1')).toBe('learner:complete:e1');
    expect(stalledDedupeKey('e1', new Date('2026-01-01T12:00:00.000Z'))).toBe(
      'learner:stalled:e1:2026-01-01'
    );
  });

  it('honours resume reminder none', () => {
    expect(allowLifecycleEmail('none')).toBe(false);
    expect(allowLifecycleEmail('email')).toBe(true);
    expect(allowLifecycleEmail(null)).toBe(true);
  });

  it('content mentions course title', () => {
    expect(lifecycleNotificationContent('not_started_d2', 'Water Fundamentals').title).toContain(
      'Water Fundamentals'
    );
  });

  it('detects started enrolments and published courses', () => {
    expect(enrollmentHasStarted(null, false)).toBe(false);
    expect(enrollmentHasStarted('lesson-1', false)).toBe(true);
    expect(enrollmentHasStarted(null, true)).toBe(true);
    // #137: course `status` is canonical; unknown or missing status fails closed (no nudge).
    expect(courseIsPublishedForNudge('published')).toBe(true);
    expect(courseIsPublishedForNudge('Published')).toBe(true);
    expect(courseIsPublishedForNudge('draft')).toBe(false);
    expect(courseIsPublishedForNudge(null)).toBe(false);
  });

  it('builds certificate API path', () => {
    expect(completionCertificateApiPath('abc')).toBe('/api/lms/enrollments/abc/certificate');
  });
});
