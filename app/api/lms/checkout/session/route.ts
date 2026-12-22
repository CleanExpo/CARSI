import { NextRequest, NextResponse } from 'next/server';

import { getStripeClient } from '@/lib/api/stripe';
import {
  checkoutSessionMatches,
  classifyCheckoutLookupError,
  classifyCheckoutSession,
  type CheckoutLookupExpectation,
} from '@/lib/payment-confirmation';

/**
 * GET /api/lms/checkout/session?session_id=&course=[&purchase_mode=team] — paid session email
 * for guest account setup (no auth). The caller names the checkout it expects; a paid session
 * for any other course or product returns 400 and no email (UNI-4231).
 */
export async function GET(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get('session_id')?.trim();
  if (!sessionId) {
    return NextResponse.json({ detail: 'session_id required' }, { status: 400 });
  }

  const expected: CheckoutLookupExpectation = {
    courseSlug: request.nextUrl.searchParams.get('course'),
    purchaseMode: request.nextUrl.searchParams.get('purchase_mode') === 'team' ? 'team' : undefined,
  };
  if (!expected.courseSlug?.trim()) {
    return NextResponse.json({ detail: 'course required' }, { status: 400 });
  }

  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    return NextResponse.json({ detail: 'Stripe not configured' }, { status: 503 });
  }

  try {
    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (!checkoutSessionMatches(session.metadata, expected)) {
      return NextResponse.json({ detail: 'Session does not match this checkout' }, { status: 400 });
    }
    if (session.payment_status !== 'paid') {
      // A completed checkout whose money has not cleared is 409, so the payment page says
      // "being processed" instead of treating a real buyer's link as wrong (UNI-4231).
      if (classifyCheckoutSession(session) === 'pending') {
        return NextResponse.json({ detail: 'Payment processing' }, { status: 409 });
      }
      return NextResponse.json({ detail: 'Payment not completed' }, { status: 400 });
    }
    const email =
      session.customer_email ?? session.customer_details?.email ?? '';
    const slug = session.metadata?.course_slug ?? '';
    return NextResponse.json({
      email: email.trim().toLowerCase(),
      course_slug: slug,
      guest_checkout: session.metadata?.guest_checkout === 'true',
      purchase_mode: session.metadata?.purchase_mode === 'team' ? 'team' : 'self',
      team_seat_count: session.metadata?.team_seat_count
        ? Number.parseInt(session.metadata.team_seat_count, 10)
        : undefined,
    });
  } catch (error) {
    // Only "Stripe has no such session" is a wrong link. An outage, rate limit or network
    // failure is a 503 so the payment page never treats a real buyer's link as invalid
    // (UNI-4231).
    if (classifyCheckoutLookupError(error) === 'unavailable') {
      return NextResponse.json({ detail: 'Payment check unavailable' }, { status: 503 });
    }
    return NextResponse.json({ detail: 'Invalid session' }, { status: 400 });
  }
}
