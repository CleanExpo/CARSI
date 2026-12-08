import { describe, expect, it } from 'vitest';

import { hasLearnerJourneyContent } from '@/lib/lms/learner-journey-content';
import { EMPTY_LEARNER_LEARNING_JOURNEY } from '@/types/learner-learning-journey';

describe('hasLearnerJourneyContent', () => {
  it('is false for an empty payload', () => {
    expect(hasLearnerJourneyContent(EMPTY_LEARNER_LEARNING_JOURNEY)).toBe(false);
  });

  it('is true when milestones exist', () => {
    expect(
      hasLearnerJourneyContent({
        ...EMPTY_LEARNER_LEARNING_JOURNEY,
        milestones: [
          {
            id: 'm1',
            kind: 'certificate',
            title: 'Certificate on record',
            course_slug: 'a',
            course_title: 'A',
            occurred_at: new Date().toISOString(),
            reason: 'Stored on your record.',
            href: '/dashboard/student/credentials',
          },
        ],
      })
    ).toBe(true);
  });

  it('is true when only pathway or recommendations exist', () => {
    expect(
      hasLearnerJourneyContent({
        ...EMPTY_LEARNER_LEARNING_JOURNEY,
        pathway_next: {
          title: 'Fire',
          slug: 'fire-smoke',
          reason: 'Next in pathway',
          source: 'database',
        },
      })
    ).toBe(true);
    expect(
      hasLearnerJourneyContent({
        ...EMPTY_LEARNER_LEARNING_JOURNEY,
        course_recommendations: [
          {
            id: '1',
            slug: 'x',
            title: 'X',
            reason: 'Because',
            description: null,
            iicrc_discipline: null,
            cec_hours: null,
            thumbnail_url: null,
          },
        ],
      })
    ).toBe(true);
  });
});