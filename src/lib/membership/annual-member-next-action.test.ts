import { describe, expect, it } from 'vitest';

import {
  membershipYearProgressPercent,
  resolveAnnualMemberNextAction,
} from './annual-member-next-action';
import type { EnrollmentDto } from '@/lib/server/learner-dashboard-data';
import type { ResumeSnapshot } from '@/lib/server/learner-dashboard-data';

function enr(partial: Partial<EnrollmentDto> & Pick<EnrollmentDto, 'course_slug' | 'course_title'>): EnrollmentDto {
  return {
    id: 'e1',
    course_id: 'c1',
    status: 'active',
    enrolled_at: '2026-01-01T00:00:00.000Z',
    completion_percentage: 0,
    ...partial,
  } as EnrollmentDto;
}

const resume: ResumeSnapshot = {
  course_slug: 'water',
  course_title: 'Water course',
  lesson_id: 'l1',
  lesson_title: 'Moisture basics',
  resume_href: '/dashboard/learn/water?lesson=l1',
  last_accessed_at: '2026-01-02T00:00:00.000Z',
  course_description: null,
  lesson_index: 1,
  lesson_total: 5,
};

describe('resolveAnnualMemberNextAction', () => {
  it('prefers resume snapshot', () => {
    const action = resolveAnnualMemberNextAction({
      resume,
      enrollments: [],
      recommendations: [],
      enrolledSlugs: new Set(),
    });
    expect(action.kind).toBe('continue');
    if (action.kind === 'continue') {
      expect(action.href).toBe(resume.resume_href);
    }
  });

  it('suggests enrol when idle and a recommendation exists', () => {
    const action = resolveAnnualMemberNextAction({
      resume: null,
      enrollments: [],
      recommendations: [
        {
          id: '1',
          title: 'Mould awareness',
          slug: 'mould',
          description: null,
          iicrc_discipline: null,
          cec_hours: null,
          thumbnail_url: null,
          reason: 'Matches your interests',
        },
      ],
      enrolledSlugs: new Set(),
    });
    expect(action.kind).toBe('enrol');
  });

  it('falls back to browse', () => {
    const action = resolveAnnualMemberNextAction({
      resume: null,
      enrollments: [],
      recommendations: [],
      enrolledSlugs: new Set(),
    });
    expect(action.kind).toBe('browse');
  });
});

describe('membershipYearProgressPercent', () => {
  it('is 50% halfway through the term', () => {
    const memberSince = new Date('2026-01-01T00:00:00.000Z');
    const currentPeriodEnd = new Date('2027-01-01T00:00:00.000Z');
    const now = new Date('2026-07-01T00:00:00.000Z');
    expect(
      membershipYearProgressPercent({ memberSince, currentPeriodEnd, now }),
    ).toBe(50);
  });
});