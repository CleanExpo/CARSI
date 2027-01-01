import { afterEach, describe, expect, it, vi } from 'vitest';

import { creditBlockers, evaluatePublishGate, type PublishGateCourse } from './course-publish-gate';

const HELD = 'introduction-to-drying-difficult-materials';

const course = (slug: string): PublishGateCourse => ({
  slug,
  title: 'Course',
  description: null,
  shortDescription: null,
  thumbnailUrl: null,
  status: 'in_review',
  isPublished: false,
  modules: [],
  quizzes: [],
});
const checks = (slug: string) => evaluatePublishGate(course(slug), null).map((b) => b.check);

afterEach(() => vi.useRealTimers());

describe('publish gate: a course rewritten after its class was approved', () => {
  it('is refused while the register still gives the old credit', () => {
    vi.useFakeTimers({ now: new Date('2026-12-30') });
    expect(checks(HELD)).toContain('credit');
    expect(checks('introduction-to-porous-materials-drying')).not.toContain('credit');
  });

  it('is no longer refused for credit once the last period has ended', () => {
    expect(creditBlockers(HELD, new Date('2026-12-30'))).toHaveLength(1);
    expect(creditBlockers(HELD, new Date('2100-01-01'))).toEqual([]);
  });
});
