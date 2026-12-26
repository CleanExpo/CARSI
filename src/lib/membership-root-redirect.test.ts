import { describe, expect, it } from 'vitest';

import { membershipRootRedirectTarget } from '@/lib/membership-root-redirect';

describe('membershipRootRedirectTarget', () => {
  it('returns /membership with no query', () => {
    expect(membershipRootRedirectTarget({})).toBe('/membership');
  });

  it('preserves query parameters for campaign tracking', () => {
    expect(
      membershipRootRedirectTarget({ utm_source: 'email', utm_campaign: 'dec' }),
    ).toBe('/membership?utm_source=email&utm_campaign=dec');
  });

  it('preserves repeated keys', () => {
    expect(membershipRootRedirectTarget({ tag: ['a', 'b'] })).toBe('/membership?tag=a&tag=b');
  });
});