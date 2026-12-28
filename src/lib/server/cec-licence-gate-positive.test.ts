import { describe, it, expect, vi } from 'vitest';

/**
 * GP-498 positive control through the ACTUAL production resolvers.
 *
 * The empty-registry assertions in cec-licence-gate.test.ts would pass vacuously if the
 * production resolvers were hard-broken to always return null. This file mocks the approvals
 * registry so getApprovedCecHours reports an approval for one slug, then proves every production
 * resolver SURFACES that approved value (and still fails closed for an unapproved slug carrying a
 * stored positive). If a regression made the resolvers always-null, these assertions go red.
 */
vi.mock('@/lib/seed/cec-approvals', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/seed/cec-approvals')>();
  return {
    ...actual,
    getApprovedCecHours: (slug?: string | null) =>
      slug === 'gp498-positive-control' ? 2 : null,
    getCecApprovalEntries: () => [
      {
        slug: 'gp498-positive-control',
        status: 'approved',
        approvedHours: 2,
        approvedAt: '2024-01-18',
        expiresAt: '2027-01-18',
        iicrcReference: 'synthetic',
      },
    ],
  };
});

import { resolveCourseCredit, resolveLmsCourseCecHours } from './course-cec-hours';
import { resolveCecHours } from '@/lib/seed/cec-hours';

const APPROVED = 'gp498-positive-control';

describe('GP-498 positive control — production resolvers surface a registry approval', () => {
  it('resolveLmsCourseCecHours returns the approved hours, ignoring the stored column', () => {
    expect(resolveLmsCourseCecHours({ slug: APPROVED, cecHours: null })).toBe(2);
    expect(resolveLmsCourseCecHours({ slug: 'fundamental-business-framework', cecHours: 4 })).toBeNull();
  });

  it('resolveCecHours surfaces the approval', () => {
    expect(resolveCecHours({ slug: APPROVED })).toBe(2);
  });

  it('a finished course claims the approved hours, for the approved slug only', () => {
    const claim = (slug: string) =>
      resolveCourseCredit({
        slug,
        enrollment: { firstCompletedAt: null, completedAt: new Date('2026-03-01T00:00:00Z') },
        use: 'claim',
      }).earnedHours;
    expect(claim(APPROVED)).toBe(2);
    expect(claim('fundamental-business-framework')).toBeNull();
  });
});
