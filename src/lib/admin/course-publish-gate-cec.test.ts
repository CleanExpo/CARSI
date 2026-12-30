/**
 * GP-776: only an IICRC CEC approval in force today exempts a course from the GP-748
 * no-IICRC/CEC wording rule. A register entry that is submitted, not submitted or expired
 * is not an approval.
 */
import { describe, expect, it, vi } from 'vitest';

// Each refused entry differs from the approved one in the single field its name says, so it can only
// be refused for that reason.
vi.mock('../../../data/seed/cec-approvals.json', () => {
  const approved = {
    slug: 'approved-course',
    status: 'approved',
    approvedHours: 1,
    approvedAt: '2024-01-18',
    expiresAt: '2999-01-01',
    iicrcReference: 'synthetic',
  };
  return {
    default: {
      approvals: [
        approved,
        { ...approved, slug: 'submitted-course', status: 'submitted' },
        { ...approved, slug: 'not-submitted-course', status: 'not_submitted' },
        { ...approved, slug: 'expired-course', expiresAt: '2025-01-18' },
        { ...approved, slug: 'not-started-course', approvedAt: '2998-01-01' },
        // The approval in force was moved to priorPeriods while its renewal is with the IICRC.
        { slug: 'renewal-pending-course', status: 'submitted', priorPeriods: [approved] },
      ],
    },
  };
});

import { evaluatePublishGate, type PublishGateCourse } from './course-publish-gate';

function course(slug: string): PublishGateCourse {
  return {
    slug,
    title: 'Water damage restoration',
    description: 'Follow the IICRC S500 drying goals.',
    shortDescription: null,
    thumbnailUrl: null,
    status: 'in_review',
    isPublished: false,
    modules: [],
    quizzes: [],
  };
}

const gp748 = (slug: string) =>
  evaluatePublishGate(course(slug), null).filter((b) => /not on the IICRC CEC approvals register/.test(b.message));

describe('GP-748 exemption needs an approval in force', () => {
  it.each(['submitted', 'not-submitted', 'expired', 'not-started'])(
    'a register entry that is %s does not exempt the course',
    (state) => {
      expect(gp748(`${state}-course`)).toHaveLength(1);
    }
  );

  it('an approved register entry does exempt the course (positive control)', () => {
    expect(gp748('approved-course')).toHaveLength(0);
  });
});

describe('GP-432: which register entries make a passed assessment required', () => {
  const assessment = (slug: string) =>
    evaluatePublishGate(course(slug), null).filter((b) => b.check === 'assessment');

  it.each([
    ['approved and in force', 'approved-course'],
    ['approved, but not in force today', 'expired-course'],
    ['in force from an earlier approval, renewal pending', 'renewal-pending-course'],
  ])('%s: a course with no quiz is refused', (_state, slug) => {
    expect(assessment(slug)).toHaveLength(1);
  });

  it.each(['submitted-course', 'not-submitted-course', 'unlisted-course'])(
    '%s has no approval, so no quiz is needed',
    (slug) => {
      expect(assessment(slug)).toEqual([]);
    }
  );
});
