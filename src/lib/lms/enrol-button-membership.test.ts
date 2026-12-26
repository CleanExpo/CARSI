import { describe, expect, it, vi } from 'vitest';

import { ApiClientError } from '@/lib/api/client';
import {
  enrolButtonPrimaryLabel,
  fetchSubscriptionStatusWithRetries,
  learnPathForSlug,
  membershipEnrolUserMessage,
  membershipStatusAnnouncement,
  shouldShowPurchaseOptions,
  sleep,
} from '@/lib/lms/enrol-button-membership';

const baseLabelInput = {
  submitting: false,
  membership: 'none' as const,
  courseAccess: 'not_enrolled' as const,
  subscribed: false,
  enrolled: false,
  isPaid: true,
  purchaseMode: 'self' as const,
  teamSeats: 5,
  effectivePrice: 120,
  showDiscountHint: false,
  effectiveFree: false,
};

describe('fetchSubscriptionStatusWithRetries', () => {
  it('returns subscribed on first success', async () => {
    const fetch = vi.fn(async () => ({ has_subscription: true, status: 'active' }));
    await expect(fetchSubscriptionStatusWithRetries(fetch, 3, 0)).resolves.toEqual({
      ok: true,
      hasSubscription: true,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns none when the server reports no membership', async () => {
    const fetch = vi.fn(async () => ({ has_subscription: false, status: null }));
    await expect(fetchSubscriptionStatusWithRetries(fetch, 3, 0)).resolves.toEqual({
      ok: true,
      hasSubscription: false,
    });
  });

  it('retries twice then fails closed to check_failed', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('network');
    });
    await expect(fetchSubscriptionStatusWithRetries(fetch, 3, 0)).resolves.toEqual({
      ok: false,
      reason: 'check_failed',
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('succeeds on the third attempt', async () => {
    let calls = 0;
    const fetch = vi.fn(async () => {
      calls += 1;
      if (calls < 3) throw new Error('flaky');
      return { has_subscription: true, status: 'trialing' };
    });
    await expect(fetchSubscriptionStatusWithRetries(fetch, 3, 0)).resolves.toEqual({
      ok: true,
      hasSubscription: true,
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('treats status_check_failed in a 200 body as a failure worth retrying', async () => {
    const fetch = vi.fn(async () => ({
      has_subscription: false,
      status: null,
      status_check_failed: true,
    }));
    await expect(fetchSubscriptionStatusWithRetries(fetch, 2, 0)).resolves.toEqual({
      ok: false,
      reason: 'check_failed',
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('shouldShowPurchaseOptions', () => {
  it('hides purchase options while checking membership', () => {
    expect(
      shouldShowPurchaseOptions({
        membership: 'checking',
        courseAccess: 'not_enrolled',
        isPaid: true,
      })
    ).toBe(false);
  });

  it('hides purchase options when the membership check failed', () => {
    expect(
      shouldShowPurchaseOptions({
        membership: 'check_failed',
        courseAccess: 'not_enrolled',
        isPaid: true,
      })
    ).toBe(false);
  });

  it('hides purchase options for subscribed members', () => {
    expect(
      shouldShowPurchaseOptions({
        membership: 'subscribed',
        courseAccess: 'not_enrolled',
        isPaid: true,
      })
    ).toBe(false);
  });

  it('hides purchase options when already enrolled', () => {
    expect(
      shouldShowPurchaseOptions({
        membership: 'none',
        courseAccess: 'enrolled',
        isPaid: true,
      })
    ).toBe(false);
  });

  it('shows purchase options for a confirmed non-member on a paid course', () => {
    expect(
      shouldShowPurchaseOptions({
        membership: 'none',
        courseAccess: 'not_enrolled',
        isPaid: true,
      })
    ).toBe(true);
  });
});

describe('enrolButtonPrimaryLabel', () => {
  it('loading: checking membership', () => {
    expect(
      enrolButtonPrimaryLabel({
        ...baseLabelInput,
        membership: 'checking',
        courseAccess: 'checking',
      })
    ).toBe('Checking membership…');
  });

  it('active member: enrol free with membership', () => {
    expect(
      enrolButtonPrimaryLabel({
        ...baseLabelInput,
        membership: 'subscribed',
        subscribed: true,
      })
    ).toBe('Enrol — included in membership');
  });

  it('already enrolled: continue course', () => {
    expect(
      enrolButtonPrimaryLabel({
        ...baseLabelInput,
        enrolled: true,
        courseAccess: 'enrolled',
      })
    ).toBe('Continue course');
  });

  it('confirmed non-member: paid enrol label', () => {
    expect(enrolButtonPrimaryLabel(baseLabelInput)).toBe('Enrol — $120 AUD');
  });

  it('submitting: processing', () => {
    expect(enrolButtonPrimaryLabel({ ...baseLabelInput, submitting: true })).toBe('Processing…');
  });
});

describe('membershipStatusAnnouncement', () => {
  it('announces check failures for screen readers', () => {
    expect(
      membershipStatusAnnouncement({
        membership: 'check_failed',
        courseAccess: 'not_enrolled',
        enrolled: false,
      })
    ).toContain("couldn't check your membership");
  });
});

describe('membershipEnrolUserMessage', () => {
  it('401: session expired guidance', () => {
    const msg = membershipEnrolUserMessage(
      new ApiClientError('Sign in required.', 401, undefined, undefined, {})
    );
    expect(msg.message).toMatch(/session expired/i);
    expect(msg.nextStep).toMatch(/sign in/i);
  });

  it('403 lapsed: renew guidance', () => {
    const msg = membershipEnrolUserMessage(
      new ApiClientError('Your membership has lapsed.', 403, undefined, undefined, {
        reason: 'lapsed',
        renew_url: '/membership',
      })
    );
    expect(msg.nextStep).toContain('/membership');
  });

  it('403 without membership', () => {
    const msg = membershipEnrolUserMessage(
      new ApiClientError('An active membership is required.', 403)
    );
    expect(msg.nextStep).toMatch(/membership/i);
  });

  it('503: try again guidance', () => {
    const msg = membershipEnrolUserMessage(
      new ApiClientError('Membership is not yet available.', 503)
    );
    expect(msg.nextStep).toMatch(/try again/i);
  });
});

describe('learnPathForSlug', () => {
  it('adds a lesson query when resuming', () => {
    expect(learnPathForSlug('water-damage', 'les-1')).toBe(
      '/dashboard/learn/water-damage?lesson=les-1'
    );
  });
});

describe('sleep', () => {
  it('resolves after the delay', async () => {
    vi.useFakeTimers();
    const p = sleep(100);
    vi.advanceTimersByTime(100);
    await expect(p).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});
