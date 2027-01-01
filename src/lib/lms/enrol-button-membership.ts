import { ApiClientError } from '@/lib/api/client';

export type SubscriptionMembershipState =
  'idle' | 'checking' | 'subscribed' | 'none' | 'check_failed';

export type CourseAccessState = 'idle' | 'checking' | 'enrolled' | 'not_enrolled';

export interface SubscriptionStatusPayload {
  has_subscription: boolean;
  status: string | null;
  reason?: string;
  status_check_failed?: boolean;
}

export const MEMBERSHIP_STATUS_RETRIES = 3;
export const MEMBERSHIP_STATUS_RETRY_DELAY_MS = 400;

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch subscription status with two retries after the first failure (three attempts total).
 */
export async function fetchSubscriptionStatusWithRetries(
  fetchStatus: () => Promise<SubscriptionStatusPayload>,
  retries = MEMBERSHIP_STATUS_RETRIES,
  delayMs = MEMBERSHIP_STATUS_RETRY_DELAY_MS
): Promise<{ ok: true; hasSubscription: boolean } | { ok: false; reason: 'check_failed' }> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const data = await fetchStatus();
      if (data.status_check_failed) {
        throw new Error('status_check_failed');
      }
      return { ok: true, hasSubscription: Boolean(data.has_subscription) };
    } catch {
      if (attempt < retries - 1) {
        await sleep(delayMs);
      }
    }
  }
  return { ok: false, reason: 'check_failed' };
}

export function learnPathForSlug(slug: string, resumeLessonId?: string | null): string {
  const base = `/dashboard/learn/${encodeURIComponent(slug)}`;
  if (resumeLessonId?.trim()) {
    return `${base}?lesson=${encodeURIComponent(resumeLessonId.trim())}`;
  }
  return base;
}

export function shouldShowPurchaseOptions(input: {
  membership: SubscriptionMembershipState;
  courseAccess: CourseAccessState;
  isPaid: boolean;
}): boolean {
  if (!input.isPaid) return false;
  if (input.membership === 'checking' || input.membership === 'check_failed') return false;
  if (input.courseAccess === 'checking') return false;
  if (input.courseAccess === 'enrolled') return false;
  if (input.membership === 'subscribed') return false;
  return input.membership === 'none';
}

/** Only once we know there is no membership: guest checkout is another way to pay for an included course. */
export function shouldOfferGuestCheckoutAlternate(input: {
  membership: SubscriptionMembershipState;
}): boolean {
  return input.membership === 'none';
}

export function enrolButtonPrimaryLabel(input: {
  submitting: boolean;
  membership: SubscriptionMembershipState;
  courseAccess: CourseAccessState;
  subscribed: boolean;
  enrolled: boolean;
  isPaid: boolean;
  purchaseMode: 'self' | 'team';
  teamSeats: number;
  effectivePrice: number;
  listPriceAud?: number;
  showDiscountHint: boolean;
  effectiveFree: boolean;
}): string {
  if (input.submitting) return 'Processing…';
  if (
    input.membership === 'checking' ||
    input.courseAccess === 'checking' ||
    (input.membership === 'idle' && input.courseAccess === 'idle')
  ) {
    return 'Checking membership…';
  }
  if (input.enrolled) return 'Continue course';
  if (input.subscribed) return 'Enrol — included in membership';
  if (input.purchaseMode === 'team' && input.isPaid) {
    const total = input.effectivePrice * input.teamSeats;
    return `Enrol team — $${total.toFixed(0)} AUD (${input.teamSeats} seats)`;
  }
  if (input.showDiscountHint && input.listPriceAud != null) {
    return input.isPaid
      ? `Enrol — $${input.effectivePrice.toFixed(0)} AUD (was $${input.listPriceAud.toFixed(0)})`
      : 'Enrol Free';
  }
  return input.isPaid ? `Enrol — $${input.effectivePrice.toFixed(0)} AUD` : 'Enrol Free';
}

export function membershipStatusAnnouncement(input: {
  membership: SubscriptionMembershipState;
  courseAccess: CourseAccessState;
  enrolled: boolean;
}): string | null {
  if (input.membership === 'checking' || input.courseAccess === 'checking') {
    return 'Checking membership status.';
  }
  if (input.membership === 'check_failed') {
    return "We couldn't check your membership. Use Try again.";
  }
  if (input.enrolled) return 'You are already enrolled in this course.';
  if (input.membership === 'subscribed') {
    return 'Included in your yearly membership — no payment required. Enrol to start.';
  }
  if (input.membership === 'none') return 'Purchase options are available.';
  return null;
}

export interface MembershipEnrolUserMessage {
  message: string;
  nextStep: string;
}

export function membershipEnrolUserMessage(err: ApiClientError): MembershipEnrolUserMessage {
  if (err.status === 401) {
    return {
      message: 'Your session expired before we could enrol you with membership.',
      nextStep: 'Sign in again, then choose Enrol — included in membership.',
    };
  }
  if (err.status === 403) {
    const renew =
      typeof err.payload?.renew_url === 'string' ? err.payload.renew_url : '/membership';
    if (err.payload?.reason === 'lapsed') {
      return {
        message: err.message || 'Your membership has lapsed.',
        nextStep: `Renew at ${renew} to enrol in new courses. Your progress and certificates are kept.`,
      };
    }
    return {
      message: err.message || 'You need an active membership to enrol this way.',
      nextStep:
        'Renew or start membership from the membership page, or buy this course individually.',
    };
  }
  if (err.status === 503) {
    return {
      message: err.message || 'Membership enrolment is not available right now.',
      nextStep: 'Try again in a few minutes. If this keeps happening, contact support.',
    };
  }
  return {
    message: err.message || 'Could not enrol with your membership.',
    nextStep: 'Try again. The server will verify your membership before granting access.',
  };
}
