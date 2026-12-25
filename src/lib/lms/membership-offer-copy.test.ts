import { describe, expect, it } from 'vitest';

import {
  INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS,
  membershipCommercialLines,
  membershipPrimaryCtaLabel,
} from './membership-offer-copy';
import { INDIVIDUAL_MEMBERSHIP, formatMembershipAud } from './membership-prices';

describe('membership offer copy', () => {
  it('uses the shared trial constant and price from membership-prices', () => {
    expect(INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS).toBe(7);
    const lines = membershipCommercialLines();
    const trialLine = lines.find((l) => l.id === 'trial-price')!.text;
    expect(trialLine).toContain(`${INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS}-day free trial`);
    expect(trialLine).toContain(formatMembershipAud(INDIVIDUAL_MEMBERSHIP));
  });

  it('uses one primary CTA label for new and lapsed renew', () => {
    expect(membershipPrimaryCtaLabel(null)).toBe('Start yearly membership');
    expect(membershipPrimaryCtaLabel('active')).toBe('Start yearly membership');
    expect(membershipPrimaryCtaLabel('lapsed')).toBe('Renew yearly membership');
  });
});