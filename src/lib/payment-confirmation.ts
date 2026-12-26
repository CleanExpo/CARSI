/**
 * One rule for every "thank you" page that follows a Stripe checkout (UNI-4231, LB-D2/LB-D3).
 *
 * A page may say a payment went through only after the server has checked the Checkout
 * Session with Stripe. Any other outcome gets neutral wording and a way to get help. None
 * of the neutral wording says the visitor has not paid: a real buyer whose check is slow,
 * or whose bank payment is still clearing, must never be told that.
 *
 * This file is pure (no Stripe import) so the client course page can share the wording.
 * The server check lives in payment-confirmation-check.ts.
 */

export type PaymentCheckState =
  /** Stripe says this session is paid (or complete with nothing to pay). */
  | 'confirmed'
  /** Stripe has the session and it is complete, but the money has not cleared yet. */
  | 'pending'
  /** No session reference on the link. */
  | 'missing'
  /** Stripe does not know the session, it is not complete, or it belongs to another product. */
  | 'not_found'
  /** The check could not run: Stripe not configured, network, rate limit, outage or timeout. */
  | 'unavailable';

/** The minimum of a Stripe Checkout Session this rule reads. */
export type CheckoutSessionLike = {
  status?: string | null;
  payment_status?: string | null;
  mode?: string | null;
  metadata?: Record<string, string> | null;
};

export const PAYMENT_SUPPORT_EMAIL = 'support@carsi.com.au';
export const PAYMENT_HELP_PATH = '/contact';

/** Decide what a retrieved session proves. */
/** True when Checkout completed with a subscription trial (no charge yet). */
export function isTrialMembershipCheckout(session: CheckoutSessionLike): boolean {
  return session.mode === 'subscription' && session.payment_status === 'no_payment_required';
}

export function classifyCheckoutSession(
  session: CheckoutSessionLike,
): Extract<PaymentCheckState, 'confirmed' | 'pending' | 'not_found'> {
  // An open or expired checkout proves nothing, whatever its payment flag says.
  if (session.status === 'open' || session.status === 'expired') return 'not_found';
  if (session.payment_status === 'paid') return 'confirmed';
  if (session.status === 'complete') {
    if (session.payment_status === 'no_payment_required') return 'confirmed';
    // A completed checkout whose money has not cleared yet (for example BECS direct debit).
    return 'pending';
  }
  return 'not_found';
}

/**
 * Only "Stripe has no such session" means the link is wrong. Every other failure is an
 * unavailable check, because the buyer may well have paid.
 */
export function classifyCheckoutLookupError(
  error: unknown,
): Extract<PaymentCheckState, 'not_found' | 'unavailable'> {
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; statusCode?: unknown; type?: unknown };
    if (e.code === 'resource_missing') return 'not_found';
    if (e.type === 'StripeInvalidRequestError' && e.statusCode === 404) return 'not_found';
  }
  return 'unavailable';
}

/**
 * A session reference from a query string. A repeated `session_id` arrives as an array;
 * it identifies no single session, so it reads as missing rather than crashing the page.
 */
export function normaliseSessionId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const id = value.trim();
  return id || undefined;
}

/**
 * What an HTTP status from the paid-session lookup (/api/lms/checkout/session) means.
 * 409 = Stripe has the checkout but the money has not cleared; 408, 429 and 5xx = the
 * check could not run; any other refusal = this link does not prove a payment.
 */
export function lookupFailureState(
  status: number,
): Exclude<PaymentCheckState, 'confirmed' | 'missing'> {
  if (status === 409) return 'pending';
  if (status === 408 || status === 429 || status >= 500) return 'unavailable';
  return 'not_found';
}

/**
 * Which checkout a page expects a paid-session lookup to prove. The lookup route
 * (/api/lms/checkout/session) owns the match: it returns the buyer's email only for a
 * session of this course (and, when asked, a team purchase), so no page can accept a paid
 * session for some other product (UNI-4231 review rounds 1 and 2).
 */
export type CheckoutLookupExpectation = {
  courseSlug: string | null | undefined;
  purchaseMode?: 'team';
};

/** The one way a page builds the lookup URL; the route rejects a call that names no course. */
export function checkoutLookupPath(sessionId: string, expected: CheckoutLookupExpectation): string {
  const params = new URLSearchParams({ session_id: sessionId, course: expected.courseSlug ?? '' });
  if (expected.purchaseMode) params.set('purchase_mode', expected.purchaseMode);
  return `/api/lms/checkout/session?${params.toString()}`;
}

/** True only when the session's own metadata is for the expected course (and team, if asked). */
export function checkoutSessionMatches(
  metadata: Record<string, string> | null | undefined,
  expected: CheckoutLookupExpectation,
): boolean {
  const want = (expected.courseSlug ?? '').trim().toLowerCase();
  if (!want) return false;
  if ((metadata?.course_slug ?? '').trim().toLowerCase() !== want) return false;
  if (expected.purchaseMode === 'team' && metadata?.purchase_mode !== 'team') return false;
  return true;
}

export type PaymentNoticeCopy = { heading: string; body: string };

const DO_NOT_PAY_AGAIN = `Please do not pay again. Email ${PAYMENT_SUPPORT_EMAIL} with the email address you used at checkout and we will confirm it for you.`;

/** Neutral wording for every state except 'confirmed'. */
export function paymentNoticeCopy(
  state: Exclude<PaymentCheckState, 'confirmed'>,
): PaymentNoticeCopy {
  switch (state) {
    case 'pending':
      return {
        heading: 'Your payment is being processed',
        body: `Some payment methods take a little time to clear. We will email you when it has. ${DO_NOT_PAY_AGAIN}`,
      };
    case 'unavailable':
      return {
        heading: 'We could not check your payment just now',
        body: `Please refresh this page in a minute. If you have already paid, ${DO_NOT_PAY_AGAIN.charAt(0).toLowerCase()}${DO_NOT_PAY_AGAIN.slice(1)}`,
      };
    case 'missing':
    case 'not_found':
      return {
        heading: 'We cannot confirm a payment from this link',
        body: `This page confirms a payment only after we have checked it. If you have just paid, ${DO_NOT_PAY_AGAIN.charAt(0).toLowerCase()}${DO_NOT_PAY_AGAIN.slice(1)}`,
      };
  }
}
