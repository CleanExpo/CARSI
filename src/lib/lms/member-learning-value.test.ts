import { describe, expect, it } from 'vitest';

import {
  formatIllustrativeMemberSavings,
  membershipStatusChipLabel,
} from '@/lib/lms/member-learning-value';

describe('member-learning-value copy helpers', () => {
  it('labels active membership states', () => {
    expect(
      membershipStatusChipLabel({
        status: 'active',
        reason: 'active',
        cancelAtPeriodEnd: false,
      }),
    ).toBe('Yearly membership active');
    expect(
      membershipStatusChipLabel({
        status: 'trialing',
        reason: 'active',
        cancelAtPeriodEnd: false,
      }),
    ).toBe('Free trial active');
    expect(
      membershipStatusChipLabel({
        status: 'past_due',
        reason: 'grace',
        cancelAtPeriodEnd: false,
      }),
    ).toBe('Payment grace period');
  });

  it('formats illustrative savings in AUD', () => {
    expect(formatIllustrativeMemberSavings(0)).toBeNull();
    expect(formatIllustrativeMemberSavings(495)).toMatch(/\$495/);
  });
});