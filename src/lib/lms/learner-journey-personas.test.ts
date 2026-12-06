import { describe, expect, it } from 'vitest';

import {
  assembleLearnerJourney,
  buildActivityNudges,
  buildLearnerMilestones,
  buildResumeNudge,
  journeyHeadline,
  pickReturningFocus,
} from '@/lib/lms/learner-journey-insights';
import { hasLearnerJourneyContent as hasContent } from '@/lib/lms/learner-journey-content';
import { EMPTY_LEARNER_LEARNING_JOURNEY } from '@/types/learner-learning-journey';

const baseEnrollment = {
  id: 'e1',
  course_slug: 'water-damage-restoration-fundamentals',
  course_title: 'Water Restoration Practitioner',
  iicrc_discipline: 'WRT',
  completion_percentage: 35,
  last_lesson_id: 'lesson-2',
  last_lesson_title: 'Moisture inspection',
  last_activity_at: new Date(Date.now() - 20 * 86400000).toISOString(),
  enrollment_status: 'active',
  completed_at: null,
  certificate_issued_at: null,
  all_lessons_complete: false,
};

describe('learner journey personas (P3)', () => {
  it('new learner with no enrolments has empty payload', () => {
    expect(hasContent(EMPTY_LEARNER_LEARNING_JOURNEY)).toBe(false);
    const nudges = buildActivityNudges({
      enrollments: [],
      nextLessons: [],
      liveOffers: [],
    });
    expect(nudges).toHaveLength(0);
  });

  it('active learner gets resume nudge for last opened lesson', () => {
    const resume = {
      course_slug: baseEnrollment.course_slug,
      course_title: baseEnrollment.course_title,
      lesson_id: 'lesson-2',
      lesson_title: 'Moisture inspection',
      last_activity_at: baseEnrollment.last_activity_at,
    };
    const nudge = buildResumeNudge(resume, { returning: pickReturningFocus([baseEnrollment], resume) });
    expect(nudge?.href).toContain('lesson-2');
    expect(nudge?.reason).toMatch(/days ago/i);
  });

  it('returning learner headline acknowledges gap', () => {
    const returning = pickReturningFocus([baseEnrollment], {
      course_slug: baseEnrollment.course_slug,
      course_title: baseEnrollment.course_title,
      lesson_id: 'lesson-2',
      lesson_title: 'Moisture inspection',
      last_activity_at: baseEnrollment.last_activity_at,
    });
    expect(returning?.days_since).toBeGreaterThanOrEqual(14);
    expect(
      journeyHeadline({ skillGaps: [], activityNudges: [], pathway: null, returning })
    ).toMatch(/Welcome back/i);
  });

  it('milestone only when certificate timestamp exists', () => {
    const milestones = buildLearnerMilestones([
      {
        ...baseEnrollment,
        certificate_issued_at: new Date().toISOString(),
      },
    ]);
    expect(milestones).toHaveLength(1);
    expect(milestones[0].kind).toBe('certificate');
  });

  it('does not invent completion milestone without server status', () => {
    const milestones = buildLearnerMilestones([
      {
        ...baseEnrollment,
        all_lessons_complete: true,
        completed_at: new Date().toISOString(),
        enrollment_status: 'active',
      },
    ]);
    expect(milestones).toHaveLength(0);
  });

  it('completed enrolment produces course_complete milestone', () => {
    const milestones = buildLearnerMilestones([
      {
        ...baseEnrollment,
        enrollment_status: 'completed',
        completed_at: new Date().toISOString(),
      },
    ]);
    expect(milestones.some((m) => m.kind === 'course_complete')).toBe(true);
  });

  it('incomplete progress still yields journey content via nudge', () => {
    const payload = assembleLearnerJourney({
      courseRecommendations: [],
      activityNudges: [
        {
          id: 'next-l1',
          kind: 'lesson',
          title: 'Next module',
          reason: 'Continue your enrolled course.',
          href: '/dashboard/learn/a?lesson=l1',
          course_slug: 'a',
          course_title: 'A',
          discipline_label: null,
        },
      ],
      skillGaps: [],
      pathwayNext: null,
      milestones: [],
    });
    expect(hasContent(payload)).toBe(true);
    expect(payload.headline).toMatch(/Pick up your next lesson/i);
  });
});