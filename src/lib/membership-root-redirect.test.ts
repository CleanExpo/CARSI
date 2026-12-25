import { describe, expect, it } from 'vitest';

import { membershipRootRedirectTarget } from '@/lib/membership-root-redirect';

describe('membershipRootRedirectTarget', () => {
  it('redirects to /membership/enrol with no query', () => {
    expect(membershipRootRedirectTarget({})).toBe('/membership/enrol');
  });

  it('preserves query parameters for campaign tracking', () => {
    expect(
      membershipRootRedirectTarget({ utm_source: 'email', utm_campaign: 'dec' }),
    ).toBe('/membership/enrol?utm_source=email&utm_campaign=dec');
  });

  it('preserves repeated keys', () => {
    expect(membershipRootRedirectTarget({ tag: ['a', 'b'] })).toBe(
      '/membership/enrol?tag=a&tag=b',
    );
  });
});